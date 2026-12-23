import { useRef, useState } from "react"
import { contacts, quickReplies, type Contact } from "../device/cmf/personal"
import type { Bytes } from "../device/cmf/frames"
import type { WatchModel } from "../device/watchModels"
import type { Run } from "./CmfPanel"
import { Select } from "./Controls"

const input = "w-full min-w-0 rounded-xl bg-tile px-3 py-3"
const group = "space-y-3 border-t border-soft/15 pt-4"
const action = "pill w-full bg-ink text-page"
const note = "text-xs leading-relaxed text-soft"

function ContactEditor({
  old,
  index,
  save,
  canRemove,
}: {
  old?: Contact
  index: number
  save: (index: number, contact: Contact | null) => void
  canRemove: boolean
}) {
  return (
    <details className="space-y-3 rounded-xl border border-soft/20 p-3">
      <summary className="cursor-pointer break-words">{old?.name ?? "Ajouter un contact"}</summary>
      <form
        className="space-y-3"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          save(index, { name: String(fields.get("name")), number: String(fields.get("phone")) })
        }}
      >
        <label className="block">
          Nom <input className={input} name="name" required maxLength={32} defaultValue={old?.name} />
        </label>
        <label className="block">
          Téléphone{" "}
          <input
            className={input}
            name="phone"
            type="tel"
            required
            maxLength={25}
            defaultValue={old?.number}
          />
        </label>
        <button className={action}>{old ? "Enregistrer ce contact" : "Ajouter à la montre"}</button>
        {old && canRemove && (
          <button className="pill bg-tile" type="button" onClick={() => save(index, null)}>
            Retirer de la montre
          </button>
        )}
      </form>
    </details>
  )
}
function List({ run, replies = false }: { run: Run; replies?: boolean }) {
  const generation = useRef(0)
  const [data, setData] = useState<Bytes>()
  const [revision, setRevision] = useState(0)
  const title = replies ? "Réponses rapides" : "Contacts favoris"
  function save(index: number, value: Contact | string | null) {
    if (
      !data ||
      !confirm(
        value === null
          ? "Retirer ce contact de la montre et réécrire la liste restante ?"
          : "Réécrire la liste sur la montre avec cette modification ?",
      )
    )
      return
    run(async (s) => {
      const token = ++generation.current
      setData(undefined)
      const next = await s.editList(data, index, value)
      if (token === generation.current) setData(next)
      setRevision((n) => n + 1)
      return title + " · liste vérifiée sur la montre."
    })
  }
  const people = data && !replies ? contacts(data) : []
  return (
    <details
      className={group}
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          generation.current++
          setData(undefined)
        }
      }}
    >
      <summary className="cursor-pointer">{title}</summary>
      <p className={note}>
        {replies
          ? "Modifiez les messages enregistrés sur la montre. L’envoi des SMS reste géré par le téléphone."
          : "Lit uniquement les favoris de la montre. Aucun accès au carnet du téléphone."}{" "}
        Les données restent dans cette session.
      </p>
      <button
        className={action}
        onClick={() =>
          run(async (s) => {
            const token = ++generation.current
            setData(undefined)
            const next = await s.list(replies ? "replies" : "contacts")
            if (token === generation.current) setData(next)
            setRevision((n) => n + 1)
            return title + " · lecture reçue."
          })
        }
      >
        {replies ? "Lire les réponses" : "Lire les contacts"}
      </button>
      {data && (
        <div key={revision} className="space-y-2">
          {replies ? (
            quickReplies(data).map((row, i) => (
              <form
                key={row.id}
                autoComplete="off"
                className="space-y-2 pb-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  save(i, String(new FormData(e.currentTarget).get("reply")))
                }}
              >
                <label>
                  Réponse {i + 1}
                  <input
                    required
                    maxLength={128}
                    className={input}
                    name="reply"
                    defaultValue={row.msg}
                  />
                </label>
                <button className="pill bg-tile">Enregistrer la réponse {i + 1}</button>
              </form>
            ))
          ) : (
            <>
              {people.map((person, i) => (
                <ContactEditor
                  key={i}
                  index={i}
                  old={person}
                  canRemove={people.length > 1}
                  save={save}
                />
              ))}
              {people.length < 20 && (
                <ContactEditor index={people.length} canRemove={false} save={save} />
              )}
            </>
          )}
        </div>
      )}
    </details>
  )
}
export function Personal({ run, id }: { run: Run; id: WatchModel["id"] }) {
  return (
    <>
      <List run={run} />
      {id !== "D395" && <List run={run} replies />}
      {id !== "D399" && (
        <details className={group}>
          <summary className="cursor-pointer">Message sur la montre</summary>
          <p className={note}>
            Le texte sera visible sur la montre. Les notifications du téléphone ne sont pas transférées.
          </p>
          <form
            className="space-y-2"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget,
                fields = new FormData(form)
              run(async (s) => {
                const response = await s.sendMessage(
                  String(fields.get("title")),
                  String(fields.get("text")),
                )
                form.reset()
                return response
              })
            }}
          >
            <input
              aria-label="Titre du message"
              className={input}
              name="title"
              defaultValue="Nothing X Web"
              maxLength={20}
              required
            />
            <input
              aria-label="Texte du message"
              className={input}
              placeholder="Message"
              name="text"
              maxLength={128}
              required
            />
            <button className={action}>Envoyer à la montre</button>
          </form>
        </details>
      )}
      <details className={group}>
        <summary className="cursor-pointer">Profil d’activité</summary>
        <p className={note}>
          Ces données personnelles remplacent le profil sur la montre et peuvent modifier ses
          estimations. La PWA ne les conserve pas. Réservé aux adultes.
        </p>
        <form
          className="space-y-2"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget,
              fields = new FormData(form)
            if (confirm("Envoyer ces quatre valeurs et remplacer le profil de la montre ?"))
              run(async (s) => {
                const response = await s.health(
                  Number(fields.get("height")),
                  Number(fields.get("weight")),
                  Number(fields.get("age")),
                  Number(fields.get("sex")),
                )
                form.reset()
                return response
              })
          }}
        >
          {(
            [
              ["Taille en cm", "height", 100, 240],
              ["Poids en kg", "weight", 30, 250],
              ["Âge en années", "age", 18, 100],
            ] as const
          ).map(([label, key, min, max]) => (
            <label className="block" key={key}>
              {label}
              <input className={input} name={key} type="number" min={min} max={max} required />
            </label>
          ))}
          <Select name="sex" aria-label="Sexe du profil" defaultValue="" required>
            <option value="" disabled>
              Sexe du profil
            </option>
            <option value="0">Femme</option>
            <option value="1">Homme</option>
          </Select>
          <button className={action}>Remplacer le profil</button>
        </form>
      </details>
    </>
  )
}
