// Package resource assembles the foundational resource module. Only cmd/ imports it.
package resource

import (
	"fmt"
	"time"

	"github.com/goforj/wire"
	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
	bizresource "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/resource"
	bizupload "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/upload"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/data/blobadapter"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/data/persistence"
	"github.com/chovy-ai/batonai/server/internal/infra/blob"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Config configures thresholds and TTLs for the resource module. Zero fields use defaults.
type Config struct {
	AccessURLTTL    time.Duration
	SingleThreshold int64
	DefaultPartSize int64
	MaxUploadSize   int64
	SingleTTL       time.Duration
	MultipartTTL    time.Duration
	PartSignTTL     time.Duration
}

// Deps supplies the infrastructure dependencies of the resource module.
type Deps struct {
	Store  store.Service
	Blob   blob.Service
	Config Config
}

// ProviderSet supplies the resource module to wire.
var ProviderSet = wire.NewSet(New)

type (
	uploadManager   = bizupload.Manager
	resourceManager = bizresource.Manager
)

type service struct {
	*uploadManager
	*resourceManager
}

var _ contract.Service = (*service)(nil)

// New constructs the resource module and returns its contract. It starts no background goroutines.
func New(deps *Deps) contract.Service {
	repo := persistence.NewRepository(deps.Store)
	blobs := blobadapter.New(deps.Blob)
	idgen := uuidv7Gen{}
	clk := realClock{}
	resMgr := bizresource.New(repo, blobs, idgen, clk, bizresource.Config{
		AccessURLTTL: deps.Config.AccessURLTTL,
		MaxPutSize:   deps.Config.MaxUploadSize,
	})
	upMgr := bizupload.New(repo, blobs, resMgr, idgen, clk, bizupload.Config{
		SingleThreshold: deps.Config.SingleThreshold,
		DefaultPartSize: deps.Config.DefaultPartSize,
		MaxUploadSize:   deps.Config.MaxUploadSize,
		SingleTTL:       deps.Config.SingleTTL,
		MultipartTTL:    deps.Config.MultipartTTL,
		PartSignTTL:     deps.Config.PartSignTTL,
	})
	return &service{uploadManager: upMgr, resourceManager: resMgr}
}

type uuidv7Gen struct{}

func (uuidv7Gen) NewID() (string, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return "", fmt.Errorf("generate uuidv7: %w", err)
	}
	return id.String(), nil
}

type realClock struct{}

func (realClock) Now() time.Time { return time.Now().UTC() }
