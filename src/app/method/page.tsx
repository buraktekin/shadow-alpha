import { MODEL } from "@/lib/scoring";

export const metadata = { title: "How it works · shadow-alpha" };

const SOURCES = [
  {
    color: "bg-insider",
    name: "Insider purchases",
    body: "Officers, directors and 10% owners must report trades in their own company to the SEC within two business days (Form 4). We count only open-market purchases (code P) and sales (code S). Stock grants, option exercises, tax withholding and gifts are ignored because they aren't decisions to put money in.",
  },
  {
    color: "bg-congress",
    name: "Congressional trades",
    body: "Members of Congress disclose stock trades under the STOCK Act, often weeks after the trade. We score and measure from the disclosure date, the first day you could have known, never the trade date. Amounts are disclosed as ranges, so we use the midpoint.",
  },
  {
    color: "bg-activist",
    name: "Activist stakes",
    body: "A Schedule 13D means someone crossed 5% ownership and intends to influence the company. Passive 13G filings are ignored.",
  },
  {
    color: "bg-news",
    name: "News",
    body: "Headlines with clear catalysts (raised guidance, FDA approval, SEC probe) nudge a score up or down. News is capped and can never create a suggestion on its own.",
  },
];

export default function MethodPage() {
  return (
    <div className="pt-6 max-w-3xl">
      <h1 className="display text-[52px] leading-none">How a pick is made</h1>
      <p className="text-ink-2 text-[17px] mt-4">
        The idea is simple: people with the best information sometimes put their own money where their knowledge is, and the law makes
        them tell everyone. shadow-alpha reads those disclosures, weighs them, and shows you every piece behind each pick.
      </p>

      <h2 className="text-lg font-semibold mt-10 mb-3">Where the evidence comes from</h2>
      <ul className="space-y-4">
        {SOURCES.map((s) => (
          <li key={s.name} className="flex gap-4">
            <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${s.color}`} aria-hidden />
            <div>
              <h3 className="font-semibold">{s.name}</h3>
              <p className="text-ink-2 mt-0.5">{s.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <h2 className="text-lg font-semibold mt-10 mb-3">How evidence becomes a score</h2>
      <div className="panel px-5 py-4">
        <p className="display text-[24px]">points = base × role × size × modifiers × recency</p>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[9rem_1fr] text-[15px]">
          <dt className="font-medium">Base</dt>
          <dd className="text-ink-2">
            Insider buy {MODEL.base.insider_buy}, activist stake {MODEL.base.activist_stake}, Congress buy {MODEL.base.congress_buy}, insider sale{" "}
            {MODEL.base.insider_sell}, Congress sale {MODEL.base.congress_sell}. Insiders sell for many ordinary reasons, so sales count for much less than buys.
          </dd>
          <dt className="font-medium">Role</dt>
          <dd className="text-ink-2">CEO, CFO, president or chair ×1.5 · other officers ×1.2 · directors ×1.0 · 10% owners ×0.8</dd>
          <dt className="font-medium">Size</dt>
          <dd className="text-ink-2">Log-scaled dollars: $10K ×0.30, $100K ×0.53, $1M ×0.77, $10M ×1.0, capped at ×1.2</dd>
          <dt className="font-medium">Modifiers</dt>
          <dd className="text-ink-2">
            Pre-planned 10b5-1 buys ×{MODEL.plannedFactor.buy} and sales ×{MODEL.plannedFactor.sell}; amendments ×{MODEL.amendmentFactor}. Several different insiders buying
            ×{MODEL.clusterBonus[2]} (two) or ×{MODEL.clusterBonus[3]} (three or more). Two or more kinds of money agreeing ×{MODEL.confirmationBonus}.
          </dd>
          <dt className="font-medium">Recency</dt>
          <dd className="text-ink-2">
            Halves every {MODEL.halfLifeDays.insider_buy} days for insiders, {MODEL.halfLifeDays.congress_buy} for Congress and activists, {MODEL.halfLifeDays.news_positive} for news,
            counted from when the information became public.
          </dd>
          <dt className="font-medium">Conviction</dt>
          <dd className="text-ink-2">
            The points for a stock are added up and mapped to 0–100. A stock is suggested at {MODEL.minConviction} or more, and only if insiders, Congress or an
            activist put real money in.
          </dd>
        </dl>
      </div>

      <h2 className="text-lg font-semibold mt-10 mb-3">How we keep ourselves honest</h2>
      <ul className="list-disc pl-5 space-y-2 text-ink-2">
        <li>Every pick links to the original filing or article.</li>
        <li>Performance is measured from the first price you could have traded at after the information became public, never earlier.</li>
        <li>Every call is compared with the S&amp;P 500 over the same days, and the track record keeps every call, good or bad.</li>
        <li>Sources that fail are shown as failed. Nothing is filled in with estimates or placeholder data.</li>
      </ul>

      <h2 className="text-lg font-semibold mt-10 mb-3">What this can&apos;t do</h2>
      <p className="text-ink-2">
        No signal is reliable all the time. Insiders can be wrong, congressional disclosures arrive weeks late, and short-term prices are
        mostly noise. Research suggests insider purchases have historically carried some information, but nothing here guarantees future
        results. This is a research tool, not investment advice. Use the paper test to judge it with your own eyes before risking real money.
      </p>
    </div>
  );
}
