# Search EAN

A lightweight Chrome extension (Manifest V3) that scans the active product page for an EAN/GTIN and article number/SKU.

## Install in Chrome

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Choose **Load unpacked**.
5. Select the repository's `extension` folder.
6. Open a product page and click the Search EAN extension icon.

## How it works

- Enter an EAN or article number in the popup and press **Find** to open Hamleys' product listing and submit the identifier through the site's own search field (rather than guessing a `/search` URL).
- After the storefront updates to search results, the extension attempts to open the first product result automatically.

- Reads Product JSON-LD structured data.
- Checks common page state objects and embedded JSON.
- Checks explicitly labeled EAN/barcode and article/SKU fields in page markup.
- Validates GTIN/EAN check digits before displaying a barcode.
- Offers copy buttons for the detected EAN and SKU.

The scan runs locally in the active tab when the popup is opened or when **Scan again** is clicked. It does not send page content to a server.

## Notes

- A product page may expose a SKU but not its EAN, or vice versa.
- If a site stores identifiers in a custom state object or returns them only from an API, the extractor may need a site-specific adapter.
- The extension does not search arbitrary 13-digit numbers without a label, to reduce false matches.
- Chrome's `activeTab` permission is used, so access is granted for the tab when the extension is invoked.
