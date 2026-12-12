type Opt = string | [string, string];

type Props = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "number" | "date" | "textarea" | "select";
  defaultValue?: string | number;
  options?: Opt[];
  wide?: boolean;
  required?: boolean;
  autoComplete?: string;
  hint?: string;
  /** Set when the same field name appears in two forms on one page, so labels stay tied to the right input. */
  id?: string;
};

export function Field({ name, label, type = "text", defaultValue, options, wide, required, autoComplete, hint, id: given }: Props) {
  const id = given ?? "f_" + name;
  const common = { id, name, defaultValue: defaultValue ?? "", required, "aria-describedby": hint ? id + "_h" : undefined };
  return (
    <label className={"field" + (wide ? " wide" : "")} htmlFor={id}>
      <span>{label}</span>
      {type === "textarea" ? (
        <textarea {...common} rows={5} />
      ) : type === "select" ? (
        <select {...common}>
          {(options ?? []).map((o) => {
            const [v, t] = Array.isArray(o) ? o : [o, o];
            return (
              <option key={v} value={v}>
                {t}
              </option>
            );
          })}
        </select>
      ) : (
        <input
          {...common}
          type={type === "number" ? "text" : type}
          inputMode={type === "number" ? "decimal" : undefined}
          autoComplete={autoComplete}
        />
      )}
      {hint && (
        <small id={id + "_h"} className="muted">
          {hint}
        </small>
      )}
    </label>
  );
}
