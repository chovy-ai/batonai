package tlscert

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
	"time"
)

const renewBefore = 30 * 24 * time.Hour

// Load reuses a valid identity or replaces it and publishes its public leaf.
// The caller must serialize startup for the same directory.
func Load(dir string) (Identity, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return Identity{}, fmt.Errorf("create TLS directory: %w", err)
	}
	if err := os.Chmod(dir, 0o700); err != nil {
		return Identity{}, fmt.Errorf("restrict TLS directory: %w", err)
	}
	path := filepath.Join(dir, "identity.pem")
	data, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return Identity{}, fmt.Errorf("read TLS identity: %w", err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	pair, err := tls.X509KeyPair(data, data)
	if stat, statErr := os.Stat(path); statErr == nil && stat.Mode().Perm()&0o077 != 0 {
		err = errors.New("TLS private key is accessible to other users")
	}
	if err != nil || !valid(&pair, now) {
		data, err = generate(now)
		if err != nil {
			return Identity{}, err
		}
		pair, err = tls.X509KeyPair(data, data)
		if err != nil {
			return Identity{}, fmt.Errorf("parse generated TLS identity: %w", err)
		}
		if err := atomicWrite(path, data); err != nil {
			return Identity{}, err
		}
	}
	public := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: pair.Certificate[0]})
	certPath := filepath.Join(dir, "cert.pem")
	previous, err := os.ReadFile(certPath)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return Identity{}, fmt.Errorf("read published TLS certificate: %w", err)
	}
	if !bytes.Equal(previous, public) {
		if err := atomicWrite(certPath, public); err != nil {
			return Identity{}, err
		}
	}
	hash := sha256.Sum256(pair.Certificate[0])
	return Identity{Certificate: pair, PEM: string(public), Fingerprint: "sha256/" + base64.StdEncoding.EncodeToString(hash[:])}, nil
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

func atomicWrite(path string, data []byte) (writeResult error) {
	file, err := os.CreateTemp(filepath.Dir(path), ".tls-*")
	if err != nil {
		return fmt.Errorf("create temporary TLS file: %w", err)
	}
	defer func() {
		if writeResult != nil {
			if err := os.Remove(file.Name()); err != nil && !errors.Is(err, os.ErrNotExist) {
				writeResult = errors.Join(writeResult, fmt.Errorf("remove temporary TLS file: %w", err))
			}
		}
	}()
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
