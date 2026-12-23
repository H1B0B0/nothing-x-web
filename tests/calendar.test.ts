import { test } from "node:test"
import assert from "node:assert/strict"
import { calendarEvents, calendarFile, maxCalendarSize } from "../src/device/cmf/calendar.ts"
import { changed, tasks } from "../src/device/cmf/planner.ts"
import { batteryAlerts } from "../src/device/cmf/alerts.ts"

const ics = (...list: string[]) =>
  "BEGIN:VCALENDAR\r\n" +
  list.map((s) => "BEGIN:VEVENT\r\n" + s + "\r\nEND:VEVENT\r\n").join("") +
  "END:VCALENDAR\r\n"
const event = "SUMMARY:Réunion\\, équipe\r\n  bleue\r\nDTSTART;TZID=Europe/Paris:20300604T130000"
const now = Date.UTC(2030, 0, 1)
test("calendar import ignores nested alarms, past, recurring, cancelled, all-day and duplicate events", () => {
  const text = ics(
    event + "\nBEGIN:VALARM\nSUMMARY:Other\nEND:VALARM",
    event,
    event + "\nRRULE:FREQ=WEEKLY",
    event + "\nSTATUS:CANCELLED",
    "SUMMARY:Holiday\nDTSTART;VALUE=DATE:20300605",
    "SUMMARY:Old\nDTSTART:20290301T100000Z",
  )
  assert.deepEqual(calendarEvents(text, now), {
    upcoming: [{ title: "Réunion, équipe bleue", at: Date.UTC(2030, 5, 4, 11) / 1000 }],
    skipped: 5,
  })
})
test("ambiguous times, missing wall times, unknown zones and invalid dates cannot move appointments", () => {
  const event = (v: string) => "SUMMARY:Test\nDTSTART;TZID=Europe/Paris:" + v
  const text = ics(
    event("20300331T023000"),
    event("20301027T023000"),
    event("20300231T100000"),
    event("20300604T100000Z"),
    "DTSTART;TZID=bad/timezone:20300604T120000\nSUMMARY:x",
    event("20300604T150000"),
  )
  assert.equal(calendarEvents(text, now).skipped, 5)
  assert.throws(() => calendarEvents("x".repeat(maxCalendarSize + 1)))
  assert.throws(() => calendarEvents(ics("BEGIN:VALARM")))
  assert.throws(() => calendarEvents("BEGIN:VCALENDAR\nMETHOD:CANCEL\nEND:VCALENDAR"))
})
test("merged reminders preserve unrelated data and block duplicates, expired, oversized and invalid values", () => {
  const event = { title: "Cours", at: Date.UTC(2099, 5, 1) / 1000 }
  const one = changed(Uint8Array.of(1, 0), { kind: "tasks", events: [event] })
  const add = (...events: (typeof event)[]) => changed(one, { kind: "tasks", events })
  const two = add({ ...event, title: "Atelier" })
  assert.deepEqual(tasks(two)[0], tasks(one)[0])
  assert.equal(tasks(two)[1].id, 2)
  assert.throws(() => add(event))
  assert.throws(() => add({ ...event, at: 1 }))
  assert.throws(() => add({ ...event, title: "É".repeat(80) }))
  assert.throws(() => add(...Array.from({ length: 40 }, (_, i) => ({ ...event, title: "rdv" + i }))))
})
test("ICS export round-trips UTF-8 titles and escapes without injecting fields", () => {
  const title = "Œ".repeat(50) + "\\;, fin"
  const entry = {
    id: 1,
    title,
    at: Date.UTC(2030, 1, 1) / 1000,
    enabled: true,
    repeat: 0,
    days: 0,
    done: false,
  }
  const file = calendarFile([entry, { ...entry, id: 2, repeat: 1 }], now)!
  assert.ok(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75))
  assert.deepEqual(calendarEvents(file, now).upcoming, [{ title, at: entry.at }])
  assert.throws(() => calendarFile([{ ...entry, title: "A\nORGANIZER:X" }], now))
})
test("battery alerts require transitions on the same live device", () => {
  const rows = (percent: number, charging = false, id = 3) => [
    { id, model: "B173" as const, state: { battery: { 2: { percent, charging } } } },
  ]
  assert.deepEqual(batteryAlerts([], rows(17)), [])
  assert.deepEqual(batteryAlerts(rows(23), rows(17, true)), [])
  assert.deepEqual(batteryAlerts(rows(23), rows(17, false, 5)), [])
  assert.deepEqual(batteryAlerts(rows(21), rows(20)), ["Ear (3) · Gauche 20 %"])
  assert.deepEqual(batteryAlerts(rows(20), rows(18)), [])
  assert.deepEqual(batteryAlerts(rows(98, true), rows(100)), ["Ear (3) · Gauche chargé à 100 %"])
})
