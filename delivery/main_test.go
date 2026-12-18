package main

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRoutes(t *testing.T) {
	files, err := assets()
	if err != nil {
		t.Fatal(err)
	}
	h := handler(files)
	for _, q := range []struct {
		method, url, requestHost, origin string
		want                             int
	}{
		{"GET", "/", host, "", 200}, {"GET", "/index.html", host, "", 200},
		{"GET", "/?fresh=1", host, "", 200}, {"HEAD", "/", host, "", 200},
		{"GET", "/../", host, "", 404}, {"GET", "/./", host, "", 404},
		{"GET", "/../people.xlsx", host, "", 404},
		{"GET", "/public/", host, "", 404}, {"GET", "/source/", host, "", 404},
		{"GET", "/results.xlsx", host, "", 404}, {"GET", "/people.xlsx", host, "", 404},
		{"GET", "/docs/index.html", host, "", 404}, {"GET", "/.openai/hosting.json", host, "", 404},
		{"GET", "/", "localhost:48173", "", 403},
		{"POST", "/", host, "", 405}, {"OPTIONS", "/", host, "", 405},
		{"GET", "/", host, "https://example.com", 403},
		{"GET", "/", host, "http://" + host, 200},
	} {
		r := httptest.NewRequest(q.method, q.url, nil)
		r.Host = q.requestHost
		if q.origin != "" {
			r.Header.Add("Origin", q.origin)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != q.want {
			t.Fatalf("%s %s: %d not %d", q.method, q.url, w.Code, q.want)
		}
		if q.method == "HEAD" && w.Body.Len() != 0 {
			t.Fatal("HEAD sent a body")
		}
		if q.want == 200 && q.method == "GET" && !bytes.Equal(w.Body.Bytes(), files["/"].data) {
			t.Fatal("index content changed")
		}
		if w.Header().Get("Access-Control-Allow-Origin") != "" || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("origin or cache header changed")
		}
		if !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
			t.Fatal("missing origin protection")
		}
	}
}

func TestLoopback(t *testing.T) {
	files, err := assets()
	if err != nil {
		t.Fatal(err)
	}
	s := httptest.NewServer(handler(files))
	defer s.Close()
	for name, file := range files {
		req, err := http.NewRequest(http.MethodGet, s.URL+name, nil)
		if err != nil {
			t.Fatal(err)
		}
		req.Host = host
		resp, err := s.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		got, err := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if err != nil || !bytes.Equal(got, file.data) || resp.Header.Get("Content-Type") != file.mime {
			t.Fatalf("asset mismatch on %s", name)
		}
	}
}
