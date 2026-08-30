export default function HowItWorks({ username }: { username: string }) {
  return (
    <div className="flex h-full flex-col gap-4 p-5">
      <div className="flex items-center gap-2.5">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="2.2" fill="var(--color-teal-hi)" />
          <path
            d="M4.2 4.2a5.4 5.4 0 0 0 0 7.6M11.8 4.2a5.4 5.4 0 0 1 0 7.6"
            stroke="var(--color-teal-hi)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <h2 className="panel-label !text-fog-300">How the badge works</h2>
      </div>

      <ol className="space-y-3 text-[0.83rem] leading-relaxed text-fog-300">
        <li className="flex gap-3">
          <span className="font-mono text-[0.7rem] font-bold text-teal-hi">01</span>
          <p>
            On <span className="font-mono text-fog-200">/{username}/live/chat</span> the pill
            carrying the CSS-module class{" "}
            <code className="rounded bg-ink-950/80 px-1.5 py-0.5 font-mono text-[0.74rem] text-amber-hi">
              liveCount_online_users
            </code>{" "}
            is rendered by a React app — the raw HTML contains no number at all.
          </p>
        </li>
        <li className="flex gap-3">
          <span className="font-mono text-[0.7rem] font-bold text-teal-hi">02</span>
          <p>
            The number is hydrated from Aparat&rsquo;s private live API — the same payload the
            live page itself loads.{" "}
            <code className="font-mono text-[0.74rem] text-gain">stat.online_cnt</code> is the raw
            count (the API even ships{" "}
            <code className="font-mono text-[0.74rem]">formatted_online_cnt</code>, the
            Persian-formatted string shown in the pill), and{" "}
            <code className="font-mono text-[0.74rem] text-amber-hi">
              live_status.type&nbsp;===&nbsp;&quot;connected&quot;
            </code>{" "}
            is the live flag. The legacy v1 JSON:API exposes the same count as{" "}
            <code className="font-mono text-[0.74rem]">data.attributes.online_users</code> and
            answers <code className="font-mono text-[0.74rem] text-loss">404</code> when the
            channel is offline.
          </p>
        </li>
        <li className="flex gap-3">
          <span className="font-mono text-[0.7rem] font-bold text-teal-hi">03</span>
          <p>
            The chat page re-polls that payload, and so does this console — on the interval you
            choose, straight through or via a CORS relay if the browser is blocked. It diffs
            consecutive <code className="font-mono text-[0.74rem]">online_cnt</code> readings and
            rolls the digits up or down.
          </p>
        </li>
      </ol>

      <div className="code-block mt-auto overflow-x-auto p-4 text-[0.72rem] leading-relaxed">
        <p className="text-fog-500">
          <span className="text-teal-hi">GET</span>{" "}
          <span className="text-fog-200">
            https://www.aparat.com/api/fa/v2/Live/LiveStream/show/username/
            <span className="text-amber-hi">{username}</span>
          </span>
        </p>
        <p className="mt-2 text-fog-400">
          <span className="text-gain">200</span> {"→"} {'{ "live_status": { "type": "connected" }, "stat": { '}
          <span className="text-gain">&quot;online_cnt&quot;: 1284</span>
          {', "peak_cnt": 1932, … }, … }'}
        </p>
        <p className="mt-3 text-fog-500">
          <span className="text-teal-hi">GET</span>{" "}
          <span className="text-fog-300">/api/fa/v1/live/live/info/username/{username}</span>{" "}
          <span className="text-fog-500">// legacy fallback</span>
        </p>
        <p className="text-fog-400">
          <span className="text-gain">200</span> {"→"} {'{ "data": { "attributes": { '}
          <span className="text-gain">&quot;online_users&quot;: 1284</span>
          {", … } } }"}{"  "}
          <span className="text-loss">404</span> {"→"} {'{ "errors": [ … ] }'}
        </p>
      </div>
    </div>
  );
}
