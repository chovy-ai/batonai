package claude

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strconv"
)

func (a *Adapter) remapClaudeLog(ctx context.Context, source []byte, session string) ([]byte, error) {
	var branch bytes.Buffer
	ids := make(map[string]string)
	lines := bytes.Split(source, []byte{'\n'})
	for index, line := range lines {
		if err := ctx.Err(); err != nil {
			return nil, fmt.Errorf("cancel Claude history branch: %w", err)
		}
		if len(bytes.TrimSpace(line)) == 0 {
			continue
		}
		var record map[string]json.RawMessage
		if err := json.Unmarshal(line, &record); err != nil {
			if index == len(lines)-1 {
				break // An active provider may not yet have completed its trailing record.
			}
			return nil, fmt.Errorf("decode Claude history line %d: %w", index+1, err)
		}
		if err := a.remapClaudeEntry(record, ids, session); err != nil {
			return nil, err
		}
		data, err := json.Marshal(record)
		if err != nil {
			return nil, fmt.Errorf("encode history branch line %d: %w", index+1, err)
		}
		branch.Write(data)
		branch.WriteByte('\n')
	}
	return branch.Bytes(), nil
}

func (a *Adapter) remapClaudeEntry(record map[string]json.RawMessage, ids map[string]string, session string) error {
	if len(record["sessionId"]) > 0 {
		record["sessionId"] = json.RawMessage(strconv.Quote(session))
	}
	for _, field := range []string{"uuid", "parentUuid", "logicalParentUuid", "leafUuid"} {
		var before string
		if json.Unmarshal(record[field], &before) != nil || !claudeUUID.MatchString(before) {
			continue
		}
		after, exists := ids[before]
		if !exists {
			id, err := a.ids.New()
			if err != nil {
				return fmt.Errorf("assign Claude history record ID: %w", err)
			}
			after = id.String()
			ids[before] = after
		}
		record[field] = json.RawMessage(strconv.Quote(after))
	}
	return nil
}
