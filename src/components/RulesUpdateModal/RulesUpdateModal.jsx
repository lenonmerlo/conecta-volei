import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { getRulesUpdates } from "../../domain/rulesUpdates";
import Button from "../Button/Button";
import "./RulesUpdateModal.css";

export default function RulesUpdateModal() {
  const { user, acceptCurrentRules, logout } = useAuth();
  const dialog = useRef(null);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const sections = getRulesUpdates(user.rulesAcceptedVersion);

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  async function handleAccept(event) {
    event.preventDefault();
    if (!agreed || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await acceptCurrentRules();
      if (!result.success) setError(result.error || "Não foi possível salvar a confirmação. Tente novamente.");
    } catch {
      setError("Não foi possível salvar a confirmação. Verifique a conexão e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="rules-update" aria-labelledby="rules-update-title"
      aria-describedby="rules-update-description" onCancel={(event) => event.preventDefault()}>
      <form onSubmit={handleAccept} className="rules-update__form">
        <header>
          <h2 id="rules-update-title">Atualizamos as regras</h2>
          <p id="rules-update-description">Confira os trechos atualizados e confirme para continuar.</p>
        </header>
        <div className="rules-update__content" tabIndex={0} aria-label="Trechos do regulamento para leitura">
          {sections.map((section, index) => (
            <section key={`${section.id}-${index}`}>
              <h3>{section.title}</h3>
              {section.items.map((item) => <p key={item}>{item}</p>)}
            </section>
          ))}
        </div>
        <label className="rules-update__agreement">
          <input type="checkbox" checked={agreed} disabled={saving}
            onChange={(event) => setAgreed(event.target.checked)} />
          <span>Li, entendi e estou de acordo com as alterações.</span>
        </label>
        {error && <p role="alert" className="rules-update__error">{error}</p>}
        <div className="rules-update__actions">
          <Button type="submit" disabled={!agreed || saving}>{saving ? "Salvando..." : "Confirmar e continuar"}</Button>
          <Button variant="secondary" onClick={logout} disabled={saving}>Sair da conta</Button>
        </div>
      </form>
    </dialog>
  );
}
