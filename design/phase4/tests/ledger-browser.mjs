/**
 * Native IDB regression test, isolated in a freshly named temporary database.
 * Node 24: node design/phase4/tests/ledger-browser.mjs > /path/to/qa/index.html
 * Serve that page on localhost (not in the production build) and open it.
 * Both ledger clients open a new IDB connection on every transaction.
 */
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

async function ledgerTests({ createLedger, remaining, eligible }) {
  const name = "meow-lotto-qa-" + crypto.randomUUID()
  const a = createLedger(name), b = createLedger(name)
  const passed = []
  function ok(condition, check) {
    if (!condition) throw new Error(check)
    passed.push(check)
  }
  async function expect(task, code) {
    try { await task } catch (error) {
      ok(error.code === code, "rejected " + code + " (received " + error.code + ")")
      return
    }
    throw new Error("Missing rejection: " + code)
  }
  function request(operation) {
    return new Promise((resolve, reject) => {
      operation.onsuccess = () => resolve(operation.result)
      operation.onerror = () => reject(operation.error)
    })
  }
  const people = Array.from({ length: 1000 }, (_, n) => ({
    id: "Q" + String(n).padStart(4, "0"),
    name: "Sample " + n % 20, department: "Group " + n % 13
  }))
  try {
    const initial = await a.read()
    ok(!initial.pending && !initial.people.length && !initial.prizes.length &&
      initial.revision === 0 && !initial.history.length, "empty initial state")
    await expect(a.replacePeople([]), "INVALID_PERSON")
    await expect(a.addPeople([{id: "", name: "No ID"}]), "INVALID_PERSON")
    await expect(a.addPeople([{id: "x", name: "  "}]), "INVALID_PERSON")
    await expect(a.replacePeople([...people, {id:" ｑ０００１ ",name:"Alias"}]), "DUPLICATE_ID")
    ok((await a.read()).revision === 0, "invalid rows leave initial database untouched")
    const imported = await a.replacePeople(people, 0)
    ok(imported.people.length === 1000 && eligible(imported).length === 1000, "1,000 people with repeated names")
    await expect(b.addPeople([{id:"new",name:"New"}, {id:"q0001",name:"Alias"}]), "DUPLICATE_ID")
    await expect(b.savePerson({id:"q0001",name:"Alias"}), "DUPLICATE_ID")
    await expect(b.deletePerson("Q0001", 0), "STALE")
    ok((await b.read()).people.length === 1000, "rejected append is atomic")
    await a.addPeople([{id:"   guest ",name:"  Guest  "}])
    const edited = await a.savePerson({id:"guest",name:"Guest #2"})
    ok(edited.people.at(-1).name === "Guest #2", "add and edit by stable ID")
    await a.deletePerson("guest")
    await expect(a.savePrize({id:"p",name:"X",capacity:0}), "INVALID_PRIZE")
    await expect(a.savePrize({id:"p",name:"X",capacity:5,batchSize:6}), "INVALID_PRIZE")
    await a.savePrize({id:"regular",name:"Regular",capacity:12,batchSize:5})
    await expect(a.savePrize({id:"d",name:"REGULAR"}), "DUPLICATE_PRIZE")
    await a.savePrize({id:"bonus",name:"Bonus",bonus:true})
    await a.savePrize({id:"temp",name:"Temp"})
    const setup = await a.deletePrize("temp")
    ok(setup.prizes.length === 2 && remaining(setup,"regular") === 12 &&
      remaining(setup,"bonus") === 1000, "bounded and unbounded prize")
    await expect(a.begin("regular",0), "INVALID_COUNT")
    await expect(a.begin("regular",1.5), "INVALID_COUNT")
    await expect(a.begin("regular",13), "CAPACITY")
    await expect(a.begin("unknown",1), "NOT_FOUND")
    await expect(a.begin("bonus",1001), "EXHAUSTED")
    const race = await Promise.allSettled([a.begin("regular",5), b.begin("regular",5)])
    ok(race.filter(r => r.status === "fulfilled").length === 1 &&
      race.some(r => r.status === "rejected" && r.reason.code === "PENDING"),
      "two writers on separate connections -> one pending")
    const pending = await createLedger(name).read()
    const {id: first, winners} = pending.pending
    ok(eligible(pending).length === 995 && remaining(pending,"regular") === 7 &&
      new Set(winners.map(w => w.id)).size === 5, "pending recovered on new client; reserves five winners")
    await expect(a.replacePeople(people), "PENDING")
    await expect(a.deletePrize("regular"), "PENDING")
    await expect(a.savePerson(people[0]), "PENDING")
    await expect(a.cancel("wrong-id"), "STALE")
    await expect(a.confirm("wrong-id"), "STALE")
    ok(JSON.stringify((await b.read()).pending) === JSON.stringify(pending.pending), "pending cannot mutate")
    const cancelled = await b.cancel(first)
    ok(!cancelled.pending && !cancelled.history.length && remaining(cancelled,"regular") === 12 &&
      eligible(cancelled).length === 1000, "cancel releases all slots without approving winners")
    await expect(a.confirm(first), "STALE")
    const second = (await b.begin("regular",5,cancelled.revision)).pending
    ok(second.id !== first, "new ID on redraw")
    const ack = await Promise.all([a.confirm(second.id), b.confirm(second.id)])
    ok(ack.every(s => s.history.length === 1 && !s.pending && s.history[0].confirmedAt) &&
      ack[0].revision === ack[1].revision, "two confirmations commit exactly once")
    const record = ack[0].history[0], winner = record.winners[0]
    await expect(a.replacePeople(people), "HAS_HISTORY")
    await expect(a.deletePerson(winner.id), "HAS_HISTORY")
    await expect(a.deletePrize("regular"), "HAS_HISTORY")
    await expect(a.savePrize({id:"regular",name:"Regular",capacity:4}), "CAPACITY")
    await a.savePerson({...winner, name:"Correction"})
    await a.savePrize({id:"regular",name:"Revised",capacity:12,batchSize:5})
    const next = await b.begin("regular",7)
    ok(!remaining(next,"regular") &&
      JSON.stringify(next.history[0]) === JSON.stringify(record), "immutable history after roster/prize edits")
    const replay = await a.confirm(record.id)
    ok(replay.pending.id === next.pending.id && replay.revision === next.revision, "old ACK cannot commit newer draw")
    await b.confirm(next.pending.id)
    await expect(a.begin("regular",1), "CAPACITY")
    const large = await a.begin("bonus",988)
    const final = await b.confirm(large.pending.id)
    const all = final.history.flatMap(r => r.winners.map(p => p.id))
    ok(all.length === 1000 && new Set(all).size === 1000 && eligible(final).length === 0,
      "1,000 distinct winners across 3 batches and 2 prizes")
    await expect(a.begin("bonus",1), "EXHAUSTED")
    ok(JSON.stringify(await createLedger(name).read()) === JSON.stringify(final), "confirmed history survives reopen")
    const db = await request(indexedDB.open(name))
    const tx = db.transaction("event","readwrite")
    tx.objectStore("event").put({...final,history:[...final.history,final.history[0]]},"current")
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    db.close()
    await expect(b.read(),"CORRUPT")
    await expect(a.begin("bonus",1),"CORRUPT")
    return passed
  } finally {
    await request(indexedDB.deleteDatabase(name))
  }
}

const engine = stripTypeScriptTypes(readFileSync(new URL('../ledger.ts', import.meta.url),'utf8'))
const html = [
  '<!DOCTYPE html><meta charset="utf-8"><title>Ledger test</title>',
  '<main><h1>Testing isolated sample ledger…</h1><pre></pre></main><script type="module">',
  engine, ledgerTests.toString(),
  'try { const results=await ledgerTests({createLedger,eligible,remaining});',
  'document.querySelector("h1").textContent="PASS: "+results.length+" checks";',
  'document.querySelector("pre").textContent=results.join("\\n"); }',
  'catch (e) { document.querySelector("h1").textContent="FAIL: "+e.message;',
  'document.querySelector("pre").textContent=e.stack; }',
  '</script>'
]
process.stdout.write(html.join('\n'))
