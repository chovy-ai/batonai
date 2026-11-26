package bot

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
)

const (
	regionFeishu = "feishu"
	regionLark   = "lark"
)

type feishuCredentials struct {
	AppID     string `json:"app_id"`
	AppSecret string `json:"app_secret"`
	Region    string `json:"region"`
}

type scriptedCredentials struct {
	AppID     string `json:"app_id"`
	AppSecret string `json:"app_secret"`
	Region    string `json:"region"`
}

func sealPurpose(botID string) string {
	return "im_bot:" + botID
}

// normalizeCredentials validates caller credentials (merging an existing secret when omitted on update)
// and returns the canonical plaintext JSON, platform app_key, and dynamically masked summary.
func normalizeCredentials(
	platform contract.Platform,
	in contract.CredentialsInput,
	existingPlain []byte,
) ([]byte, string, contract.CredentialsSummary, error) {
	switch platform {
	case contract.PlatformFeishu:
		return normalizeFeishuCredentials(in, existingPlain)
	case contract.PlatformScripted:
		return normalizeScriptedCredentials(in, existingPlain)
	default:
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("%w: unsupported platform %q", contract.ErrInvalidBotConfig, platform)
	}
}

func mergeRawCredentials(in contract.CredentialsInput) (contract.CredentialsInput, error) {
	if strings.TrimSpace(in.RawJSON) == "" {
		return in, nil
	}
	var raw feishuCredentials
	if err := json.Unmarshal([]byte(in.RawJSON), &raw); err != nil {
		return contract.CredentialsInput{}, fmt.Errorf("%w: invalid credentials json: %w", contract.ErrInvalidBotConfig, err)
	}
	if strings.TrimSpace(in.AppID) == "" {
		in.AppID = raw.AppID
	}
	if strings.TrimSpace(in.AppSecret) == "" {
		in.AppSecret = raw.AppSecret
	}
	if strings.TrimSpace(in.Region) == "" {
		in.Region = raw.Region
	}
	return in, nil
}

func firstNonEmptyTrimmed(values ...string) string {
	for _, v := range values {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func normalizeFeishuCredentials(
	in contract.CredentialsInput,
	existingPlain []byte,
) ([]byte, string, contract.CredentialsSummary, error) {
	var cur feishuCredentials
	if len(existingPlain) > 0 {
		if err := json.Unmarshal(existingPlain, &cur); err != nil {
			return nil, "", contract.CredentialsSummary{}, fmt.Errorf("decode existing feishu credentials: %w", err)
		}
	}
	merged, err := mergeRawCredentials(in)
	if err != nil {
		return nil, "", contract.CredentialsSummary{}, err
	}

	appID := firstNonEmptyTrimmed(merged.AppID, cur.AppID)
	appSecret := firstNonEmptyTrimmed(merged.AppSecret, cur.AppSecret)
	region := strings.ToLower(firstNonEmptyTrimmed(merged.Region, cur.Region, regionFeishu))
	if region != regionFeishu && region != regionLark {
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("%w: unsupported feishu region %q", contract.ErrInvalidBotConfig, region)
	}
	if appID == "" || appSecret == "" {
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("%w: feishu app_id and app_secret are required", contract.ErrInvalidBotConfig)
	}

	final := feishuCredentials{
		AppID:     appID,
		AppSecret: appSecret,
		Region:    region,
	}
	raw, err := json.Marshal(final)
	if err != nil {
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("marshal feishu credentials: %w", err)
	}
	summary := contract.CredentialsSummary{
		AppID:           final.AppID,
		AppSecretMasked: maskSecret(final.AppSecret),
		Region:          final.Region,
	}
	return raw, final.AppID, summary, nil
}

func normalizeScriptedCredentials(
	in contract.CredentialsInput,
	existingPlain []byte,
) ([]byte, string, contract.CredentialsSummary, error) {
	var cur scriptedCredentials
	if len(existingPlain) > 0 {
		if err := json.Unmarshal(existingPlain, &cur); err != nil {
			return nil, "", contract.CredentialsSummary{}, fmt.Errorf("decode existing scripted credentials: %w", err)
		}
	}
	merged, err := mergeRawCredentials(in)
	if err != nil {
		return nil, "", contract.CredentialsSummary{}, err
	}
	appID := firstNonEmptyTrimmed(merged.AppID, cur.AppID)
	appSecret := firstNonEmptyTrimmed(merged.AppSecret, cur.AppSecret)
	if appID == "" || appSecret == "" {
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("%w: scripted app_id and app_secret are required", contract.ErrInvalidBotConfig)
	}
	region := firstNonEmptyTrimmed(merged.Region, cur.Region)
	final := scriptedCredentials{AppID: appID, AppSecret: appSecret, Region: region}
	raw, err := json.Marshal(final)
	if err != nil {
		return nil, "", contract.CredentialsSummary{}, fmt.Errorf("marshal scripted credentials: %w", err)
	}
	summary := contract.CredentialsSummary{
		AppID:           final.AppID,
		AppSecretMasked: maskSecret(final.AppSecret),
		Region:          final.Region,
	}
	return raw, final.AppID, summary, nil
}

func summarizeCredentials(platform contract.Platform, plain []byte) contract.CredentialsSummary {
	if len(plain) == 0 {
		return contract.CredentialsSummary{}
	}
	switch platform {
	case contract.PlatformFeishu:
		var creds feishuCredentials
		if err := json.Unmarshal(plain, &creds); err != nil {
			return contract.CredentialsSummary{}
		}
		region := creds.Region
		if region == "" {
			region = regionFeishu
		}
		return contract.CredentialsSummary{
			AppID:           creds.AppID,
			AppSecretMasked: maskSecret(creds.AppSecret),
			Region:          region,
		}
	case contract.PlatformScripted:
		var creds scriptedCredentials
		if err := json.Unmarshal(plain, &creds); err != nil {
			return contract.CredentialsSummary{}
		}
		return contract.CredentialsSummary{
			AppID:           creds.AppID,
			AppSecretMasked: maskSecret(creds.AppSecret),
			Region:          creds.Region,
		}
	default:
		return contract.CredentialsSummary{}
	}
}

func maskSecret(secret string) string {
	n := len(secret)
	if n == 0 {
		return ""
	}
	if n <= 4 {
		return "****"
	}
	if n <= 8 {
		return "****" + secret[n-2:]
	}
	return secret[:3] + "****" + secret[n-4:]
}
