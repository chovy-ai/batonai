// Package tlscertimpl persists and rotates the daemon TLS identity.
package tlscertimpl

import (
	"bytes"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"encoding/pem"
	"errors"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/config"
	"github.com/chovy-ai/batonai/daemon/internal/tlscert"
)

const renewBefore = 30 * 24 * time.Hour

// Store keeps an atomic private identity and exposes its certificate separately for development attach.
type Store struct {
	dir string
	mu  sync.Mutex
}

var _ tlscert.Store = (*Store)(nil)

// New constructs a store for the configured directory without touching disk.
func New(cfg config.Values) *Store { return &Store{dir: cfg.TLSDirectory()} }

// ProviderSet binds the TLS identity store contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(tlscert.Store), new(*Store)))

// Load reuses a valid identity or replaces it and publishes its public leaf.
func (s *Store) Load() (tlscert.Identity, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := os.MkdirAll(s.dir, 0o700); err != nil {
		return tlscert.Identity{}, fmt.Errorf("create TLS directory: %w", err)
	}
	if err := os.Chmod(s.dir, 0o700); err != nil {
		return tlscert.Identity{}, fmt.Errorf("restrict TLS directory: %w", err)
	}
	path := filepath.Join(s.dir, "identity.pem")
	data, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return tlscert.Identity{}, fmt.Errorf("read TLS identity: %w", err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	pair, err := tls.X509KeyPair(data, data)
	if stat, statErr := os.Stat(path); statErr == nil && stat.Mode().Perm()&0o077 != 0 {
		err = errors.New("TLS private key is accessible to other users")
	}
	if err != nil || !valid(&pair, now) {
		data, err = generate(now)
		if err != nil {
			return tlscert.Identity{}, err
		}
		pair, err = tls.X509KeyPair(data, data)
		if err != nil {
			return tlscert.Identity{}, fmt.Errorf("parse generated TLS identity: %w", err)
		}
		if err := atomicWrite(path, data); err != nil {
			return tlscert.Identity{}, err
		}
	}
	public := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: pair.Certificate[0]})
	certPath := filepath.Join(s.dir, "cert.pem")
	if previous, _ := os.ReadFile(certPath); !bytes.Equal(previous, public) {
		if err := atomicWrite(certPath, public); err != nil {
			return tlscert.Identity{}, err
		}
	}
	hash := sha256.Sum256(pair.Certificate[0])
	return tlscert.Identity{Certificate: pair, PEM: string(public), Fingerprint: "sha256/" + base64.StdEncoding.EncodeToString(hash[:])}, nil
}

func valid(pair *tls.Certificate, now time.Time) bool {
	cert := pair.Leaf
	key, ok := pair.PrivateKey.(*ecdsa.PrivateKey)
	return cert != nil && ok && key.Curve == elliptic.P256() && len(pair.Certificate) == 1 &&
		cert.BasicConstraintsValid && !cert.IsCA && cert.KeyUsage == x509.KeyUsageDigitalSignature &&
		len(cert.ExtKeyUsage) == 1 && cert.ExtKeyUsage[0] == x509.ExtKeyUsageServerAuth &&
		len(cert.UnknownExtKeyUsage) == 0 && len(cert.IPAddresses) == 1 && cert.IPAddresses[0].Equal(net.IPv4(127, 0, 0, 1)) &&
		len(cert.DNSNames)+len(cert.EmailAddresses)+len(cert.URIs) == 0 &&
		cert.NotAfter.Equal(cert.NotBefore.AddDate(10, 0, 1)) && !now.Before(cert.NotBefore) &&
		cert.NotAfter.After(now.Add(renewBefore)) && cert.Issuer.String() == cert.Subject.String() &&
		cert.CheckSignature(cert.SignatureAlgorithm, cert.RawTBSCertificate, cert.Signature) == nil
}

func generate(now time.Time) ([]byte, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("generate TLS private key: %w", err)
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 128))
	if err != nil {
		return nil, fmt.Errorf("generate TLS certificate serial: %w", err)
	}
	serial.Add(serial, big.NewInt(1))
	template := &x509.Certificate{
		SerialNumber:          serial,
		Subject:               pkix.Name{CommonName: "BatonAI Daemon"},
		NotBefore:             now.AddDate(0, 0, -1),
		NotAfter:              now.AddDate(0, 0, -1).AddDate(10, 0, 1),
		BasicConstraintsValid: true,
		KeyUsage:              x509.KeyUsageDigitalSignature,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IPAddresses:           []net.IP{net.IPv4(127, 0, 0, 1)},
	}
	cert, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		return nil, fmt.Errorf("create TLS certificate: %w", err)
	}
	private, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return nil, fmt.Errorf("encode TLS private key: %w", err)
	}
	return append(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: cert}),
		pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: private})...), nil
}

func atomicWrite(path string, data []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".tls-*")
	if err != nil {
		return fmt.Errorf("create temporary TLS file: %w", err)
	}
	defer func() { _ = os.Remove(file.Name()) }()
	_, writeErr := file.Write(data)
	closeErr := file.Close()
	if err := errors.Join(writeErr, closeErr); err != nil {
		return err
	}
	if err := os.Rename(file.Name(), path); err != nil {
		return fmt.Errorf("replace TLS file: %w", err)
	}
	return nil
}
