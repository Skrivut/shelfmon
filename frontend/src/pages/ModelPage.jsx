import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { Check, CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { api } from "../api";
import Logo from "../components/Logo";

const SERIES = "#10b981";
const SURFACE = "#0f172a";
const GRID = "#1e293b";
const AXIS = { fill: "#94a3b8", fontSize: 12 };
const peso = (n) => `₱${n.toFixed(2)}`;

function useTrainingReport() {
  const [state, setState] = useState({ data: null, offline: false });
  useEffect(() => {
    let timer;
    let stopped = false;
    const poll = async () => {
      let wait = 2000;
      try {
        const data = await api.getTrainingReport();
        if (stopped) return;
        setState({ data, offline: false });
        if (data.training?.status === "training") wait = 500;
      } catch {
        if (stopped) return;
        setState((previous) => ({ ...previous, offline: true }));
      }
      timer = setTimeout(poll, wait);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return state;
}

function Command({ children }) {
  return <code className="mt-2 block overflow-x-auto rounded-lg bg-slate-950 px-4 py-3 text-sm text-emerald-300">{children}</code>;
}

function Section({ title, note, children }) {
  return (
    <section className="border-t border-slate-800 py-8">
      <h2 className="text-xl font-bold text-white">{title}</h2>
      {note && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ChartTip({ active, payload, render }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">{render(payload[0].payload)}</div>;
}

function Steps({ training }) {
  const running = training.status === "training";
  const done = training.steps.length;
  return (
    <>
      <div
        role="progressbar"
        aria-label="Training progress"
        aria-valuemin={0}
        aria-valuemax={training.total_steps}
        aria-valuenow={done}
        className="h-2 overflow-hidden rounded-full bg-slate-800"
      >
        <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${(done / training.total_steps) * 100}%` }} />
      </div>
      <ol className="mt-5 space-y-3" aria-live="polite">
        {training.steps.map((step, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <p>
              <span className="font-semibold text-white">{step.title}.</span> <span className="text-slate-300">{step.detail}</span>
            </p>
          </li>
        ))}
        {running && (
          <li className="flex gap-3 text-sm text-slate-300">
            <LoaderCircle className="mt-0.5 h-4 w-4 animate-spin text-emerald-400 motion-reduce:animate-none" aria-hidden="true" />
            Working on the next step…
          </li>
        )}
        {training.status === "failed" && <li className="text-sm font-semibold text-rose-300">Training stopped with an error. Check the terminal.</li>}
      </ol>
    </>
  );
}

function ScoreTable({ training }) {
  const { candidates = [], test, selected } = training;
  const finalScore = (name) => (!test ? null : name === selected ? test.model : name === "Category average" ? test.baseline : null);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
        <thead className="text-slate-400">
          <tr className="border-b border-slate-800">
            <th className="py-2 pr-4 font-medium">Method</th>
            <th className="py-2 pr-4 text-right font-medium">Practice error</th>
            <th className="py-2 pr-4 text-right font-medium">Final test error</th>
            <th className="py-2 pr-4 text-right font-medium">Final: within 20%</th>
            <th className="py-2 text-right font-medium">Final: R²</th>
          </tr>
        </thead>
        <tbody>
          {candidates.map((c) => {
            const f = finalScore(c.name);
            return (
              <tr key={c.name} className="border-b border-slate-800/60 text-slate-200">
                <th scope="row" className="py-2.5 pr-4 font-semibold text-white">
                  {c.name}
                  {c.name === selected && <span className="ml-2 font-normal text-slate-400">chosen</span>}
                </th>
                <td className="py-2.5 pr-4 text-right">{c.typical_error_pct}%</td>
                <td className="py-2.5 pr-4 text-right">{f ? `${f.typical_error_pct}%` : "–"}</td>
                <td className="py-2.5 pr-4 text-right">{f ? `${f.within_20_pct}%` : "–"}</td>
                <td className="py-2.5 text-right">{f ? f.r2 : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Verdict({ test }) {
  const good = test.beats_baseline;
  const Icon = good ? CircleCheck : CircleAlert;
  return (
    <div className="flex gap-4 rounded-xl bg-slate-900 p-5">
      <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${good ? "text-emerald-400" : "text-amber-400"}`} aria-hidden="true" />
      <div>
        <p className="text-lg font-bold text-white">
          {good ? "The model beat the simple average" : "The model did not beat the simple average"}
        </p>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">
          On {test.products.length} products from brands it hadn't seen in that category, the model was typically off by{" "}
          {test.model.typical_error_pct}%. Using the category's average price was off by {test.baseline.typical_error_pct}%.
          {!good && " The app doesn't use this model yet."}
        </p>
      </div>
    </div>
  );
}

export default function ModelPage() {
  const { data, offline } = useTrainingReport();
  const training = data?.training;
  const experiment = data?.experiment;
  const smTest = data?.sm_test;
  const products = training?.test?.products || [];
  const limit = Math.ceil(Math.max(10, ...products.flatMap((p) => [p.srp, p.estimate])) / 50) * 50;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-4xl px-5 py-6">
        <Link to="/" className="inline-flex min-h-[44px] items-center gap-2.5 font-black">
          <Logo size={28} /> ShelfMon
        </Link>
        <h1 className="mt-6 text-3xl font-black tracking-tight text-white sm:text-4xl">Price estimator training</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-slate-300">
          This model learns from real DTI prices, SM Markets prices and shoppers' approved shelf scans. It estimates what a product
          would normally cost, based on its category, brand and pack size.
        </p>

        {offline && (
          <div className="mt-6 rounded-xl bg-slate-900 p-5" role="status">
            <p className="font-semibold text-white">Can't reach the backend</p>
            <p className="mt-1 text-sm text-slate-300">Start it from the project folder, and this page will connect by itself:</p>
            <Command>python -m uvicorn main:app --app-dir backend --port 8000</Command>
          </div>
        )}
        {data && !training && (
          <div className="mt-6 rounded-xl bg-slate-900 p-5">
            <p className="font-semibold text-white">The model hasn't been trained yet</p>
            <p className="mt-1 text-sm text-slate-300">Run this in the backend folder and watch it here:</p>
            <Command>python -m ml.train_model --slow</Command>
          </div>
        )}

        {training && (
          <div className="mt-8">
            {training.test && <div className="mb-8"><Verdict test={training.test} /></div>}

            <Section title={training.status === "training" ? "Training now" : "Training steps"}>
              <Steps training={training} />
            </Section>

            {training.candidates && (
              <Section
                title="How the methods compare"
                note="Error is how far off a typical estimate is, so lower is better. The final test is run once, on products kept out of training."
              >
                <ScoreTable training={training} />
              </Section>
            )}

            {training.tree_curve.length > 0 && (
              <Section title="Practice error as the forest grows" note={`Typical error (%) of ${training.tree_curve_model} in the practice rounds, after every 10 trees.`}>
                <div className="h-64">
                  <ResponsiveContainer>
                    <LineChart data={training.tree_curve} margin={{ top: 8, right: 16, bottom: 20, left: 0 }}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="trees" type="number" domain={[10, 120]} ticks={[20, 40, 60, 80, 100, 120]} tick={AXIS} stroke={GRID} label={{ value: "Trees", position: "bottom", offset: 2, ...AXIS }} />
                      <YAxis domain={[0, 20]} ticks={[0, 5, 10, 15, 20]} tickFormatter={(v) => `${v}%`} tick={AXIS} stroke={GRID} width={44} />
                      <Tooltip content={<ChartTip render={(p) => `${p.trees} trees: ${p.typical_error_pct}% error`} />} cursor={{ stroke: "#475569" }} />
                      <Line dataKey="typical_error_pct" stroke={SERIES} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: SURFACE, strokeWidth: 2 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Section>
            )}

            {products.length > 0 && (
              <Section title="Estimates against real prices" note="Each dot is one final-test product. Dots on the dashed line are perfect; dots below it were estimated too low.">
                <div className="h-80">
                  <ResponsiveContainer>
                    <ScatterChart margin={{ top: 8, right: 16, bottom: 20, left: 0 }}>
                      <CartesianGrid stroke={GRID} />
                      <XAxis dataKey="srp" type="number" domain={[0, limit]} ticks={Array.from({ length: limit / 50 + 1 }, (_, i) => i * 50)} tickFormatter={(v) => `₱${v}`} tick={AXIS} stroke={GRID} label={{ value: "Real price", position: "bottom", offset: 2, ...AXIS }} />
                      <YAxis dataKey="estimate" type="number" domain={[0, limit]} ticks={Array.from({ length: limit / 50 + 1 }, (_, i) => i * 50)} tickFormatter={(v) => `₱${v}`} tick={AXIS} stroke={GRID} width={48} />
                      <ReferenceLine segment={[{ x: 0, y: 0 }, { x: limit, y: limit }]} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="6 4" />
                      <Tooltip
                        cursor={false}
                        content={
                          <ChartTip
                            render={(p) => (
                              <>
                                <p className="font-semibold text-white">{p.product_name} {p.size}</p>
                                <p>Real {peso(p.srp)}, estimated {peso(p.estimate)}</p>
                              </>
                            )}
                          />
                        }
                      />
                      <Scatter data={products} fill={SERIES} stroke={SURFACE} strokeWidth={2} isAnimationActive={false} />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
                <details className="mt-4 text-sm">
                  <summary className="min-h-[44px] cursor-pointer py-2 font-semibold text-slate-200">Show all {products.length} products</summary>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[30rem] text-left tabular-nums">
                      <thead className="text-slate-400">
                        <tr><th className="py-2 font-medium">Product</th><th className="py-2 font-medium">Category</th><th className="py-2 text-right font-medium">Real</th><th className="py-2 text-right font-medium">Estimate</th></tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.product_id} className="border-t border-slate-800/60 text-slate-200">
                            <td className="py-2 pr-3">{p.product_name} {p.size}</td><td className="py-2 pr-3">{p.category}</td>
                            <td className="py-2 text-right">{peso(p.srp)}</td><td className="py-2 text-right">{peso(p.estimate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </Section>
            )}

            <Section title="Train it again" note="Run this in the backend folder while this page is open. --slow adds short pauses so you can follow each step. Newly approved shelf scans are added each time.">
              <Command>python -m ml.train_model --slow</Command>
            </Section>
          </div>
        )}

        {smTest && (
          <Section title="Earlier test: DTI prices only, checked against SM Markets">
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Before adding SM prices, we tested the first Random Forest on {smTest.products} SM Markets products it had never
              seen. It was typically off by {smTest.model.typical_error_pct}%, against {smTest.baseline.typical_error_pct}% for
              the category average. DTI mostly lists small packs, so it guessed far too low on big ones. That's why the newer
              method starts from the category average.
            </p>
          </Section>
        )}

        {experiment && (
          <Section title="Earlier experiment: predicting price increases">
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              We first tried to predict which prices would rise in the next DTI list. It didn't work: on the{" "}
              {experiment.test_list} list it caught {experiment.model.confusion.tp} of {experiment.increases} increases and was right{" "}
              {(experiment.model.accuracy * 100).toFixed(1)}% of the time. Always guessing "no increase" would be right{" "}
              {(experiment.always_no.accuracy * 100).toFixed(1)}% of the time. Five DTI lists is too little history for this.
            </p>
          </Section>
        )}
      </main>
    </div>
  );
}
