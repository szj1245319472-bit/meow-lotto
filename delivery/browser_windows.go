package main

import (
	"fmt"
	"runtime"
	"syscall"
	"unsafe"
)

// Open a constant URL with the default browser. No shell, user-controlled
// command line, registry modification, scheduled task or elevation request.
func openPage() error {
	launch := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	if err := launch.Find(); err != nil {
		return err
	}
	uri, err := syscall.UTF16PtrFromString(launchURL)
	if err != nil {
		return err
	}
	result, _, _ := launch.Call(0, 0, uintptr(unsafe.Pointer(uri)), 0, 0, 1)
	runtime.KeepAlive(uri)
	if result <= 32 {
		return fmt.Errorf("browser error %d", result)
	}
	return nil
}
