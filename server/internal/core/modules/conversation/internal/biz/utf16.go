// Package biz implements cloud conversation state transitions, report ingestion, recovery, and handoff.
package biz

import "unicode/utf16"

// utf16Len returns the number of UTF-16 code units in s, matching JavaScript's String.length (§7.4).
func utf16Len(s string) int {
	n := 0
	for _, r := range s {
		n += utf16.RuneLen(r)
	}
	return n
}
