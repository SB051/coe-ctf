/**
 * Soft-delete rule: content rows are never DELETEd. Reads filter with `active`, deletes call
 * `softDelete`. Exceptions (real DELETE): team_members, sessions, verifications.
 */
export const active = { status: "active" } as const;

type SoftDeletable = {
  update(args: { where: { id: string }; data: { status: "deleted"; updatedById?: string } }): Promise<unknown>;
};

export function softDelete(model: SoftDeletable, id: string, actorId: string) {
  return model.update({ where: { id }, data: { status: "deleted", updatedById: actorId } });
}
