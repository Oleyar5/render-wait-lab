### TL;DR

- Compare a short fixed delay with explicit selector waits against the same original asynchronous page.
- Load each strategy in a fresh browser context and record the observed item count, readiness marker and wait outcome separately.
- Preserve a selector timeout as an observed failure rather than silently interpreting the available rows as a finished page.
- Treat the results as controlled fixture evidence, not a service benchmark or a universal waiting duration.

A page can finish parsing its initial HTML before its useful records are present. Waiting for an arbitrary interval can return an early view, while an unrelated selector can succeed without establishing that the desired content arrived.

This repository makes those assumptions inspectable. A configuration names the item selector, a readiness marker and a short list of wait strategies. Each strategy receives a new context and an independent navigation, followed by the same observation fields.

The optional remote connection uses [Nstdata Cloud Browser](https://docs.nstdata.io/docs/cloud-browser/browser-automation/overview). Strategy execution and reporting are implemented by the local Playwright program. The supplied observations came from an original fictional page running in local Chromium.

## Reproduce the asynchronous fixture

The original fixture appends three records after a deliberately delayed timer and then changes a readiness attribute.

Use Node.js 22.12 or later and install the locked library:

```bash
npm ci
```

The package pins `playwright-core` 1.62.1. The installation, test suite and browser demonstration were executed. Real local HTTP tests exercised session lifecycle requests with fictional responses; authenticated remote browser execution was not run.

The executed local browser was an existing Chromium executable supplied through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. A fresh browser download was not executed during verification. To obtain the build expected by the pinned dependency, use:

```bash
npx playwright-core install chromium
```

An existing compatible browser can instead be selected by exporting its executable path. Run the demo from the repository root:

```bash
node run.mjs demo --out runs/demo
```

The committed [Markdown table](examples/demo/report.md) and [JSON observations](examples/demo/report.json) show three strategies. In the recorded run, the short fixed delay saw zero items, the readiness selector saw three, and the missing selector timed out. One observation had the readiness marker and one wait failed.

These counts describe the supplied fixture and recorded run. A heavily delayed machine can change what is visible after a fixed duration, which is part of the reason not to treat the observed short-wait count as a general guarantee.

## Specify a condition that belongs to the content

[config.json](config.json) separates wait instructions from the fields observed afterward.

`item_selector` names the records to count. `ready_attribute_selector` names the marker whose presence is recorded after waiting. Each strategy has a distinct name and is either a `fixed` delay or a `selector` wait.

The fixture starts with an empty list carrying `data-ready="false"`. After appending three list items, its script changes the attribute to `true`. That relationship is part of the original page design; a real target needs a similarly meaningful state rather than an arbitrary heading that was already present.

A selector strategy waits for its first match to become visible. The [Locator API](https://playwright.dev/docs/api/class-locator) explains the selected wait and count operations. The separate readiness observation records whether the configured marker exists, rather than asserting every widget on the page is finished.

## Keep fixed delays and selector outcomes distinct

The report preserves how the wait ended before reporting what was observed.

A fixed strategy yields `fixed_delay_elapsed` when its configured interval passes. A successful selector strategy yields `selector_visible`. A failed selector wait yields `wait_failed`, after which the program still attempts to count the available items and readiness matches.

A wait failure is not proof that the page has no content. It can mean the selector is wrong, its target stayed hidden or the condition was not reached within the bound. The report keeps these uncertainties visible without inventing a specific root cause.

Playwright's [auto-waiting guide](https://playwright.dev/docs/actionability) describes actionability checks for actions such as clicking. Those checks do not replace an application-specific collection condition. This lab deliberately includes a fixed delay as an experiment, rather than recommending it as the default for production automation.

## Make the experiment small and repeatable

The configuration limits both the source set and the waiting work per observation.

Use one to five distinct HTTP(S) source URLs without credentials, query strings or fragments. A configuration accepts one to five named strategies. Fixed intervals are integer values from zero to 3000 milliseconds; selector timeouts are bounded from 50 to 5000 milliseconds.

The browser also has separate navigation and default operation timeouts. These bounds apply to particular operations; they are not a single guaranteed wall-clock deadline for a complete multi-page cloud workflow. The program performs no unbounded polling loop and closes each context in a `finally` block.

Each strategy starts from a new context. This avoids intentionally reusing the previous strategy's page state, but it does not make an external site deterministic. Content, network conditions and server-side experiments can still differ between observations.

The [original fixture](fixtures/index.html) uses a 700-millisecond delayed timer and no external resources. The temporary server and browser are stopped after the demo. Its saved loopback URL is an actual local observation source that is no longer available once the process exits.

## Read evidence instead of selecting a universal timeout

The observation fields help decide whether the chosen condition represents the data you intend to collect.

Each row keeps the requested source URL, target HTTP status, strategy name, strategy type, wait outcome, observed item count and readiness-marker presence. The JSON also records local versus cloud mode and cleanup state.

A selector can match too early. A readiness marker can be present but unrelated to the list. A page can have three visible records while still loading a fourth. Check the relationship between the page's state and your required data, then add explicit content assertions in the owning application.

The tool does not calculate an optimal delay, compare provider speed or certify complete rendering. Repeating a controlled fixture can test the harness; evaluating a real page requires its own expected states and evidence.

## Run a credentialed browser connection separately

Cloud mode requires your own service access and a target whose markup matches the configured selectors.

Authenticated execution with valid Cloud Browser credentials has not been run for this article. Copy [.env.example](.env.example) to `.env`, fill in your key and edit `config.json` for an authorized target. The Example Domain URL is a configuration placeholder and does not contain the fixture's asynchronous list.

The following command calls the live service and can incur browser and proxy usage. This path remains unverified with valid credentials, so begin with one approved page and a short strategy list:

```bash
node --env-file=.env run.mjs cloud --config config.json --out runs/cloud-001
```

The helper obtains session options, records a creation request ID, submits creation once and waits for readiness. It requests temporary CDP credentials and gives them to Playwright without placing them in the report.

After the task, the connection closes and the helper requests deletion and checks for `ended`. An uncertain creation outcome is not retried automatically. Inspect the saved request or session identifier when cleanup cannot be confirmed.

## Preserve observations when changing the conditions

A new output directory keeps each report tied to the configuration used for that run.

The tool refuses existing directories. Fatal setup or navigation errors return `1` and can leave only lifecycle evidence. With confirmed cloud cleanup, normal runs return `2` when a strategy wait failed and `0` otherwise. The summary does not turn a missing readiness marker after a fixed delay into proof of a complete page.

```bash
npm test
```

The tests cover strategy bounds, timeout evidence, fresh-context browser observations and real local HTTP session lifecycle handling. They need a usable local browser and permission to bind a loopback port, but no production API key.

## FAQ

**Q: Does the fixture prove a fixed delay always fails?**

No. It demonstrates one deliberately asynchronous page and the observations from the executed run. Timing and page behavior determine what a fixed wait sees.

**Q: Does a visible readiness selector prove complete rendering?**

No. It establishes the specified visibility condition. The owning application must connect that condition to its required data.

**Q: Why observe the item count after a wait failure?**

The partial observation can help diagnose an incorrect or late condition. It remains labelled with the failed wait outcome.

**Q: Can the demo run without cloud access?**

Yes. It serves original local HTML and launches local Chromium. The cloud mode is a separate path.

**Q: Do timeout values bound the entire run?**

No. Navigation and wait operations have separate bounds, and several targets or strategies add work. They do not provide a single total workflow deadline.

**Q: Can I reuse the same output directory after changing a selector?**

The tool requires a fresh directory. Keeping reports separate makes the changed condition and its observations easier to review.
