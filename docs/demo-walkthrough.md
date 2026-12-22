# DriftLess Demo Walkthrough

A quick tour of what DriftLess does, in the order a demo would show it.

## 1. Resolve expected configuration

The main consumer-facing view. Pick a product, use case, and environment (optionally narrow by region/site/version), and DriftLess resolves the exact expected value for every setting in scope — plus the real CLI and API calls to get or set it.

![Resolve view](images/ui001.png)

## 2. Managing the product catalog

On the admin side, products and their versions are first-class objects. Each version tracks how many API endpoints are known for it (pulled from the vendor's real API surface).

![Product/version management](images/ui005.png)

## 3. Defining a setting

Each setting is defined once with its CLI get/set templates and, where the vendor exposes one, its REST API get/set templates and payload shape. Settings can be scoped to specific product versions and namespace types.

![Config setting definition — SMB service](images/ui003.png)

## 4. Shared variables

Values that repeat across many settings (like a region's NTP server list) are defined once as a Variable and referenced wherever needed, instead of copy-pasted.

![Variable definition — NTP_AMER](images/ui002.png)

## 5. Layered overrides

Every setting starts from a Global Default. More specific layers (by use case, region, site, environment, etc.) override it where they apply, most-specific wins. Here, the `compadmin` local user is disabled globally but force-enabled for the `AL-ONEFS` use case, and the default layer is locked so it can't change underneath that override.

![Layered overrides — compadmin](images/ui004.png)

## 6. Adding a new override

Overrides are added inline, scoped by any combination of dimensions (use case, region, site, business unit, version, environment). Values can also be prefilled from a shared Variable.

![Adding an override](images/ui007.png)

## 7. Resolving with the override applied

Back on the Resolve view, scoping to `Application Lite` / `North America` now reflects the override — `compadmin` resolves to `true` via the `AL-ONEFS` use-case layer, and the API Set column shows the exact real request(s) that would be issued.

![Resolved result with override applied](images/ui008.png)

## 8. It's a real backend, not a mock

Every one of the above actions is a real HTTP call against a FastAPI backend and SQLite database — visible here in the dev server logs.

![Live API traffic](images/backend001.png)
