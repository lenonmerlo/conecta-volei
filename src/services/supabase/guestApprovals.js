import { supabase } from "../../lib/supabase";
import { isAdmin } from "../../domain/admins";
import { getPlayerById } from "./players";
import { logAction } from "./audit";
import { autoMigrateGuests } from "./registrations";

export async function decideGuestRegistration(registration, decision, actor) {
  if (!isAdmin(actor) || !["approved", "rejected"].includes(decision)) {
    return { success: false, error: "Apenas administradores podem avaliar convidados." };
  }
  const savedActor = await getPlayerById(actor.id);
  if (!isAdmin(savedActor) || savedActor.status !== "active") {
    return { success: false, error: "Administrador não autorizado ou inativo." };
  }
  const { data, error } = await supabase.from("game_registrations")
    .update({
      guest_approval_status: decision,
      guest_approved_by: actor.id,
      guest_approved_at: new Date().toISOString(),
      ...(decision === "rejected" ? { left_at: new Date().toISOString() } : {}),
    })
    .eq("id", registration.id)
    .eq("game_id", registration.game_id)
    .eq("slot", "guests")
    .eq("guest_approval_status", "pending")
    .is("left_at", null)
    .select("id");
  if (error || !data?.length) {
    return { success: false, error: error?.message || "Solicitação já avaliada ou retirada. Atualize a lista." };
  }
  await logAction(registration.game_id, actor.id, `guest_${decision}`, registration.guest?.name || registration.guest_name || registration.player?.name || "Convidado", registration.guest_id || null);
  if (decision === "approved") await autoMigrateGuests(registration.game_id);
  return { success: true };
}
