# IBIA · static demo (simulated, synthetic data)

This folder is a **static, offline demo** of three views of IBIA, the multi-agent AI assistant built for the final degree project *Rules or agents?*.

| View | Path | What it shows |
|---|---|---|
| Live | `vivo/` | The way in, IBIA as the router, the agents grouped by department, the data sources and the activity feed |
| Neural network | `red/` | A step-by-step explainer of the path a question takes: question, tokens, memory, router, agent, tools and data, answer |
| Office | `oficina/` | A 3D Lego-style office. Agents move between departments, and there is a guided tour |

## What is simulated

- **Nothing here is real.** There is no server, no database, no login and no connection to any company system.
- `js/mock.js` replays a fixed script of invented events **in a loop**. The events have the same shape that the real live-activity endpoint returns. It includes:
  - pallet tariff to postcode 16001 → Orders → Knowledge base → "52 €";
  - screen goes black on the dock → IT support → IT tickets (classify);
  - order PDF in a new layout → Orders → ERP (read-only validation of customer and items);
  - holiday days per year → HR → Knowledge base;
  - group turnover asked from Logistics → **blocked by permissions before reaching the model**;
  - scheduled task "Review incomplete items" → Power BI analyst → ERP.
- Agent names, questions, answers, times and figures are synthetic. Agents shown in grey are drafts.
- The real system never displays question text or who asked. The demo shows invented questions only, to explain the flow.
- The speech in the Office guided tour uses the browser's own speech synthesis, when the browser has English voices. Without them the tour shows subtitles only.

## Running it

Any static web server will do, for example:

```
cd demo_publica
python -m http.server 8080
```

Then open <http://localhost:8080/>.

All paths are relative, so the demo also works from a sub-path such as GitHub Pages (`…/rules-or-agents/vivo/`). The pages send a Content-Security-Policy with `connect-src 'none'`, so they cannot make any network request.

## Third-party code

- `lib/three.min.js`: three.js r149, MIT licence (the licence header is kept in the file).

The logo and company name appear with the company's permission.
