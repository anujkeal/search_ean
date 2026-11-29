# Search EAN

A lightweight Chrome extension (Manifest V3) that finds EAN/GTIN and article number/SKU values on product pages, and lets you look up products by identifier on Hamleys.

## Install in Chrome

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the repository's `extension` folder.
6. Open Hamleys or a product page and click the Search EAN extension icon.

## Features

- Enter an EAN or article number in the popup.
- Opens Hamleys' product listing and submits the identifier using the storefront's search input.
- Attempts to open the first product result after search navigation.
- Extracts product identifiers from Product JSON-LD, common page state objects, embedded JSON, and labeled markup.
- Validates GTIN/EAN check digits and provides copy buttons.
- Reads page data locally; it does not send page content to a server.

## Notes

- A product page may expose a SKU but not its EAN, or vice versa.
- Product lookup depends on Hamleys' current search UI and product-link structure; if no matching result appears, the storefront search page remains open.
- The extension avoids guessing from arbitrary 13-digit strings to reduce false positives.
