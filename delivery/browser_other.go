//go:build !windows

package main

// The build host tests the same HTTP server without opening a desktop app.
func openPage() error { return nil }
