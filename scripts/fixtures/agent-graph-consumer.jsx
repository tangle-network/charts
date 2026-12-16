import { runStatus } from '@tangle-network/ui/run/status-meta'
// Recorded agents exercise the format boundary; the explicit 130-agent case
// exercises windowing, selection and updates beyond the initial viewport.
function Topology() {
 if (params.has('activity')) return <RecordedActivity />
 return <TopologyExample />
}

// Drive the packed graph with successive observations from the same trace.
// The large case adds a static background roster to check isolated updates.
function RecordedActivity() {
 const [step, move] = useState(6)
 const [live, follow] = useState(true)
 const [refresh, read] = useState(0)
 const [selectedId, onSelect] = useState(null)
 const observations = recorded.spans.filter(span => span.kind !== 'pipeline').slice(0, step + 1)
 const nodes = recorded.spans.filter(span => span.kind === 'pipeline').map(span => ({
   id: span.id, label: span.name, startedAt: span.startMs, status: 'running',
   events: observations.filter(event => event.parentId === span.id)
     .map(event => ({ id: event.id, at: event.startMs, label: event.name })).slice(-4),
 }))
 if (params.has('large')) for (let i = 2; i < 130; i++) nodes.push({ id: 'agent-' + i, label: 'Agent ' + i, status: 'done' })
 const edges = nodes.slice(1).map(node => ({ from: nodes[0].id, to: node.id, kind: 'spawn' }))
 return <main>
   <h1>Recorded agent activity</h1>
   <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
     <button onClick={() => move(i => i - 1)} disabled={!step}>Previous event</button>
     <button onClick={() => move(i => i + 1)} disabled={step >= recorded.spans.length - 3}>Next event</button>
     <button onClick={() => read(n => n + 1)}>Refresh</button>
     <button onClick={() => follow(!live)}>{live ? 'Replay' : 'Follow'}</button>
     <output aria-label="Snapshot">Event {step + 1} · Snapshot {refresh + 1}</output>
     <output aria-label="Reader selection">{selectedId ?? 'No selection'}</output>
   </div>
   <AgentGraph nodes={nodes} edges={edges} layout={params.get('layout') ?? 'hub'} live={live}
     now={observations.at(-1).startMs} className="topology-pane" showLatestEvents={false}
     externalAgentReader selectedId={selectedId} onSelect={onSelect} />
 </main>
}

function TopologyExample() {
 const [selectedId, onSelect] = useState(null), [layout, setLayout] = useState(params.get('layout') ?? 'tree')
 const [tick, setTick] = useState(0)
 const [settled, setSettled] = useState(false)
 useEffect(() => { if (settled) return; const timer = setInterval(() => setTick(t => t + 1), 1000); return () => clearInterval(timer) }, [settled])
 const nested = params.has('team'), boundary = nested || params.has('large'), compact = params.has('compact')
 const nodes = boundary ? Array.from({ length: nested ? 22 : 130 }, (_, i) => ({
   id: 'agent-' + i, label: 'Agent ' + i, status: params.has('successful') ? 'done' : i === 1 ? 'failed' : i === 129 ? 'stopped' : settled ? 'done' : i === 2 ? 'needs-you' : i % 3 === 0 ? 'running' : 'done',
   turn: i === 6 ? 'Recorded boundary task ' + tick + '. The slow SQLite receipts live in `products/platform/api/src/lib/db.ts` (`monitorLocalSqliteClientPrimaryTransactionRateLimitConnections`), which labels connections only as `primary`/`transaction`.' : 'Recorded boundary task ' + tick, costUsd: i === 3 ? null : i / 100, tokens: i * 1000 + tick * 1000, model: 'glm-5.3', harness: 'opencode',
   ...(nested && i === 1 && {
     label: 'Documentation review', durationMs: 3_730_000, costBound: 'lower',
     result: 'The documentation build could not resolve the custom component referenced in the nested navigation example.',
   }),
   events: [{ id: 'event-' + i, label: 'Read source ' + tick, at: Date.now() - (params.has('quiet') && i === 0 ? 5166 * 60000 : 0) }],
 })) : recorded.spans.filter(span => span.kind === 'pipeline').map(span => ({
   id: span.id, label: span.name, status: runStatus(span.status),
   turn: 'Imported from discovery-waterfall.json',
 }))
 const sharedTools = params.has('shared-tool') ? [{ id: 'shared-tool', label: 'Read source' }] : []
 const sharedCalls = sharedTools.length ? nodes.slice(0, 2).map((node, i) => ({ id: 'source-call-' + i, from: node.id, to: 'shared-tool', kind: 'call', startedAt: Date.now() - 1000, durationMs: 10 })) : []
 // Six direct reports. Teams of five and four receive frames, the two
 // smaller branches remain individual nodes.
 const parent = i => !nested || i < 6 ? 0 : i < 11 ? 1 : i < 15 ? 2 : i < 18 ? 3 : 4
 const edges = boundary ? nodes.slice(1).map((node, i) => ({ from: nodes[parent(i)].id, to: node.id, kind: 'spawn' }))
   : recorded.spans.filter(span => span.kind === 'pipeline' && span.parentId).map(span => ({ from: span.parentId, to: span.id, kind: 'spawn' }))
 return <main>
   <aside data-host-canary className="flex text-xs"><details><summary>Source evidence</summary>Recorded from the Discovery trace.</details></aside>
   <h1>{boundary ? 'Example agent topology' : 'Recorded agent topology'}</h1>
   <button onClick={() => setLayout(layout === 'tree' ? 'hub' : 'tree')}>Switch layout</button>
   <button onClick={() => onSelect(nodes.at(-1).id)}>Select last agent</button>
   <button onClick={() => setSettled(true)}>Settle run</button>
   <output aria-label="Reader selection">{selectedId ?? 'No selection'}</output>
   <output aria-label="Stream update">{tick}</output>
   <AgentGraph externalAgentReader={nested} nodes={nodes} edges={edges} layout={layout} direction={compact ? 'LR' : 'TB'} live={!compact && !settled} now={Date.now()} wholeClaims={params.has('whole')}
     selectedId={selectedId} onSelect={onSelect} tools={sharedTools} calls={sharedCalls}
     className="topology-pane" renderAgentMark={node => <span data-host-mark={node.id}>A</span>} />
 </main>
}
