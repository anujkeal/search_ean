package com.anujkeal.searchean

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.content.Context
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView

class MainActivity : Activity() {
    private lateinit var identifier: EditText
    private lateinit var status: TextView
    private lateinit var webView: WebView
    private lateinit var progress: ProgressBar
    private var pendingQuery = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(8))
            setBackgroundColor(Color.WHITE)
        }

        val title = TextView(this).apply {
            text = "Search EAN"
            textSize = 25f
            setTextColor(Color.rgb(190, 0, 40))
            setPadding(0, 0, 0, dp(5))
        }
        root.addView(title)

        val subtitle = TextView(this).apply {
            text = "Find a Hamleys product by EAN or article number"
            textSize = 14f
            setTextColor(Color.DKGRAY)
            setPadding(0, 0, 0, dp(12))
        }
        root.addView(subtitle)

        identifier = EditText(this).apply {
            hint = "Enter EAN / SKU / article number"
            setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT
            imeOptions = EditorInfo.IME_ACTION_SEARCH
        }
        root.addView(identifier, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(52)
        ))

        val searchButton = Button(this).apply {
            text = "Find product"
            setOnClickListener { searchProduct() }
        }
        root.addView(searchButton, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(48)
        ))

        status = TextView(this).apply {
            text = "Enter an identifier to search."
            textSize = 13f
            setTextColor(Color.DKGRAY)
            setPadding(0, dp(8), 0, dp(8))
        }
        root.addView(status)

        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            setVisibility(View.GONE)
        }
        root.addView(progress, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(4)
        ))

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    this@MainActivity.progress.visibility = View.GONE
                    if (pendingQuery.isNotBlank()) {
                        status.text = "Searching Hamleys for: $pendingQuery"
                        injectNativeSearch(pendingQuery)
                    } else {
                        status.text = "Hamleys page loaded."
                    }
                }
            }
            webChromeClient = WebChromeClient()
        }
        root.addView(webView, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ))

        setContentView(root)
        identifier.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                searchProduct()
                true
            } else false
        }
        webView.loadUrl("https://hamleys.in/en/products")
    }

    private fun searchProduct() {
        val query = identifier.text.toString().trim()
        if (query.isEmpty()) {
            identifier.error = "Enter an EAN or article number"
            return
        }
        pendingQuery = query
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager)
            .hideSoftInputFromWindow(identifier.windowToken, 0)
        progress.setVisibility(View.VISIBLE)
        status.text = "Opening Hamleys…"
        webView.loadUrl("https://hamleys.in/en/products")
    }

    private fun injectNativeSearch(query: String) {
        val safeQuery = org.json.JSONObject.quote(query)
        val js = """
            (function() {
              const q = $safeQuery;
              let tries = 0;
              const findBox = () => {
                const els = [...document.querySelectorAll('input[type="search"],input[placeholder],input[aria-label]')];
                return els.find(el => {
                  const label = ((el.placeholder||'')+' '+(el.getAttribute('aria-label')||'')).toLowerCase();
                  const rect = el.getBoundingClientRect();
                  return rect.width > 0 && rect.height > 0 && (label.includes('search') || label.includes('product'));
                });
              };
              const run = () => {
                const input = findBox();
                if (!input) {
                  if (++tries < 30) return setTimeout(run, 400);
                  return;
                }
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
                setter.call(input,q);
                input.dispatchEvent(new Event('input',{bubbles:true}));
                input.dispatchEvent(new Event('change',{bubbles:true}));
                const form = input.closest('form');
                if (form) form.requestSubmit();
                else input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}));
                window.__searchEanQuery = q;
                window.__searchEanStartedAt = Date.now();
                const watch = new MutationObserver(() => {
                  if (Date.now() - window.__searchEanStartedAt < 1400) return;
                  const links = [...document.querySelectorAll('a[href]')];
                  const result = links.find(a => {
                    try {
                      const u = new URL(a.href,location.origin);
                      return u.origin === location.origin && /\/(product|products)\/[^/?#]+/i.test(u.pathname)
                        && a.getBoundingClientRect().width > 0;
                    } catch(e) { return false; }
                  });
                  if (result) {
                    watch.disconnect();
                    location.href = result.href;
                  }
                });
                watch.observe(document.documentElement,{childList:true,subtree:true});
                setTimeout(() => watch.disconnect(), 15000);
              };
              run();
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }
}
