// Package main serves only the release assets embedded by build.py. No input
// spreadsheet, winner data, request body or filesystem directory is exposed.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path"
	"strings"
	"time"
)

// The exact host is part of the IndexedDB origin. Do not select a random
// port or fall back to a different origin when a port is occupied.
const host = "127.0.0.1:48173"
const launchURL = "http://" + host + "/"

//go:embed public
var release embed.FS

var media = map[string]string{
	".html":  "text/html; charset=utf-8",
	".js":    "text/javascript; charset=utf-8",
	".mjs":   "text/javascript; charset=utf-8",
	".css":   "text/css; charset=utf-8",
	".wasm":  "application/wasm",
	".woff2": "font/woff2",
	".txt":   "text/plain; charset=utf-8",
}

type asset struct {
	data []byte
	mime string
}

func assets() (map[string]asset, error) {
	files := make(map[string]asset)
	err := fs.WalkDir(release, "public", func(p string, e fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if e.IsDir() {
			return nil
		}
		name := strings.TrimPrefix(p, "public")
		kind, ok := media[path.Ext(name)]
		if !ok {
			return fmt.Errorf("unrecognized release asset %q", name)
		}
		data, err := release.ReadFile(p)
		if err != nil {
			return err
		}
		files[name] = asset{data: data, mime: kind}
		return nil
	})
	if err != nil {
		return nil, err
	}
	index, ok := files["/index.html"]
	if !ok || !bytes.Contains(index.data, []byte("<html")) {
		return nil, errors.New("missing stage")
	}
	files["/"] = index
	return files, nil
}

func handler(files map[string]asset) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'")
		if r.Host != host || r.URL.IsAbs() || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != "http://"+host) {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		if r.ContentLength != 0 || len(r.TransferEncoding) > 0 {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		item, ok := files[r.URL.Path]
		if !ok || r.URL.RawPath != "" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", item.mime)
		w.Header().Set("Content-Length", fmt.Sprint(len(item.data)))
		w.WriteHeader(http.StatusOK)
		if r.Method == http.MethodGet {
			_, _ = w.Write(item.data)
		}
	})
}

func run(noBrowser, check bool) error {
	files, err := assets()
	if err != nil {
		return err
	}
	digest := sha256.Sum256(files["/"].data)
	if check {
		fmt.Printf("index.html  SHA-256: %x\n", digest)
		return nil
	}
	listener, err := net.Listen("tcp4", host)
	if err != nil {
		return fmt.Errorf("无法使用固定端口 48173。请先关闭旧启动器；如仍有冲突，请联系技术人员。不要在地址不明的页面中导入名单。\nCannot bind %s: %w", host, err)
	}
	defer listener.Close()
	server := &http.Server{
		Handler: handler(files), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 45 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 32 << 10,
		ErrorLog: log.New(io.Discard, "", 0),
	}
	stop, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	ended := make(chan error, 1)
	go func() { ended <- server.Serve(listener) }()
	fmt.Printf("喵喵乐透秀  |  Meow Lotto  ·  离线版  %x\n\n", digest[:5])
	fmt.Println(launchURL)
	fmt.Println("请使用同一浏览器、同一用户配置，不要用无痕窗口。")
	fmt.Println("如未自动打开，请在 Chrome 或 Edge 的普通窗口粘贴上方地址。")
	fmt.Println("演出期间保持此窗口开启。核对并导出中奖记录后，按 Ctrl+C 退出。")
	fmt.Println("Keep this window open. Export results before pressing Ctrl+C to stop.")
	if !noBrowser {
		if err := openPage(); err != nil {
			fmt.Println("请手动打开上方地址。Open the URL above in your browser.")
		}
	}
	select {
	case err := <-ended:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-stop.Done():
		ctx, done := context.WithTimeout(context.Background(), 3*time.Second)
		defer done()
		if err := server.Shutdown(ctx); err != nil {
			return err
		}
	}
	return nil
}

func main() {
	silent := flag.Bool("no-browser", false, "serve locally without opening a browser")
	check := flag.Bool("check", false, "print embedded HTML checksum and exit")
	flag.Parse()
	if err := run(*silent, *check); err != nil {
		fmt.Fprintln(os.Stderr, err)
		if !*silent && !*check {
			fmt.Println("按 Enter 关闭。Press Enter to close.")
			_, _ = fmt.Scanln()
		}
		os.Exit(1)
	}
}
