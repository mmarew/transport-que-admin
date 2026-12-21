import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext";
import {
  useAddQueueOrgMemberMutation,
  useDeleteQueueOrgMemberMutation,
  useDeactivateQueueOrgMemberMutation,
  useListQueueOrgMembersQuery,
  useReactivateQueueOrgMemberMutation,
} from "../../lib/redux/api";
import type { QueueOrgMember } from "../../types/queue";
import {
  QUEUE_DISPATCHER_ROLE,
  QUEUE_ORG_ADMIN_ROLE,
} from "../../types/queue";
import parseError from "../../utils/parseError";
import "../../pages/queue-org-manage/QueueOrgManagePage.css";

const PLATFORM_ADMIN_ROLE = 3;
const SUPER_ADMIN_ROLE = 6;

export interface QueueDispatcherCrudProps {
  queueOrganizationUniqueId: string;
}

/**
 * Dispatcher-only membership CRUD. Backend staff rules allow an active
 * QueueDispatcher (role 12) to manage other dispatchers, but not admins.
 * Org admins and platform admins can use it too.
 */
export function QueueDispatcherCrud({
  queueOrganizationUniqueId,
}: QueueDispatcherCrudProps) {
  const { t } = useTranslation();
  const { auth } = useAuth();
  const actorRoleId = Number(auth?.userData?.roleId);
  const canManage = [
    PLATFORM_ADMIN_ROLE,
    SUPER_ADMIN_ROLE,
    QUEUE_ORG_ADMIN_ROLE,
    QUEUE_DISPATCHER_ROLE,
  ].includes(actorRoleId);

  const [userUniqueId, setUserUniqueId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: membersData,
    isLoading,
    error,
  } = useListQueueOrgMembersQuery(queueOrganizationUniqueId, {
    skip: !queueOrganizationUniqueId,
  });

  const dispatchers = useMemo(() => {
    const members: QueueOrgMember[] = Array.isArray(membersData?.data)
      ? membersData.data
      : [];
    return members.filter(
      (member) => Number(member.roleId) === QUEUE_DISPATCHER_ROLE,
    );
  }, [membersData]);

  const [addMemberMutation, { isLoading: isAdding }] =
    useAddQueueOrgMemberMutation();
  const [deactivateMemberMutation, { isLoading: isDeactivating }] =
    useDeactivateQueueOrgMemberMutation();
  const [reactivateMemberMutation, { isLoading: isReactivating }] =
    useReactivateQueueOrgMemberMutation();
  const [deleteMemberMutation, { isLoading: isDeleting }] =
    useDeleteQueueOrgMemberMutation();

  const isMutating =
    isAdding || isDeactivating || isReactivating || isDeleting;

  const submitAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedUserUniqueId = userUniqueId.trim();
    if (!trimmedUserUniqueId) {
      setFormError(t("queueManage.memberUserUniqueId"));
      return;
    }

    setFormError(null);
    try {
      await addMemberMutation({
        id: queueOrganizationUniqueId,
        userUniqueId: trimmedUserUniqueId,
        roleId: QUEUE_DISPATCHER_ROLE,
      }).unwrap();
      toast.success(t("queueManage.memberAdded"));
      setUserUniqueId("");
    } catch (err: unknown) {
      setFormError(parseError(err));
    }
  };

  const onDeactivate = async (membershipId: string) => {
    if (!window.confirm(t("queueManage.confirmDeactivateMember"))) return;
    try {
      await deactivateMemberMutation({
        id: queueOrganizationUniqueId,
        membershipId,
      }).unwrap();
      toast.success(t("queueManage.memberDeactivated"));
    } catch (err: unknown) {
      toast.error(parseError(err));
    }
  };

  const onReactivate = async (membershipId: string) => {
    try {
      await reactivateMemberMutation({
        id: queueOrganizationUniqueId,
        membershipId,
      }).unwrap();
      toast.success(t("queueManage.memberReactivated"));
    } catch (err: unknown) {
      toast.error(parseError(err));
    }
  };

  const onRemove = async (membershipId: string) => {
    if (!window.confirm(t("queueManage.confirmRemoveMember"))) return;
    try {
      await deleteMemberMutation({
        id: queueOrganizationUniqueId,
        membershipId,
      }).unwrap();
      toast.success(t("queueManage.memberRemoved"));
    } catch (err: unknown) {
      toast.error(parseError(err));
    }
  };

  return (
    <section className="qom-card">
      <h2 className="qom-card-title">
        {t("queueManage.queueDispatcherCrud")}
      </h2>
      <p className="qom-hint">{t("queueManage.queueDispatcherCrudHelper")}</p>
      {!canManage && (
        <p className="qom-hint">
          {t("queueManage.onlyQueueStaffCanManageDispatchers")}
        </p>
      )}

      {isLoading && (
        <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
          {t("queueManage.loadingMembers")}
        </p>
      )}
      {Boolean(error) && <p className="qom-error-text">{parseError(error)}</p>}

      {!isLoading && !error && (
        <div style={{ overflowX: "auto" }}>
          <table className="qom-table">
            <thead>
              <tr>
                <th>{t("queueManage.name")}</th>
                <th>{t("queue.phone")}</th>
                <th>{t("queue.status")}</th>
                {canManage && <th>{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {dispatchers.map((member) => (
                <tr key={member.queueOrganizationMembershipUniqueId}>
                  <td style={{ fontWeight: 600, color: "#0f172a" }}>
                    {member.fullName}
                  </td>
                  <td style={{ color: "#64748b", fontSize: "0.8rem" }}>
                    {member.phoneNumber}
                  </td>
                  <td>
                    {member.isActive === 1 ? (
                      <span className="qom-badge-active">
                        {t("queueManage.active")}
                      </span>
                    ) : (
                      <span className="qom-badge-disabled">
                        {t("queueManage.inactive")}
                      </span>
                    )}
                  </td>
                  {canManage && (
                    <td>
                      {member.isActive === 1 ? (
                        <div className="qom-row-actions">
                          <button
                            type="button"
                            className="qom-btn qom-btn-ghost"
                            disabled={isMutating}
                            onClick={() =>
                              onDeactivate(
                                member.queueOrganizationMembershipUniqueId,
                              )
                            }
                          >
                            {t("queueManage.deactivate")}
                          </button>
                          <button
                            type="button"
                            className="qom-btn qom-btn-danger"
                            disabled={isMutating}
                            onClick={() =>
                              onRemove(
                                member.queueOrganizationMembershipUniqueId,
                              )
                            }
                          >
                            {t("queueManage.remove")}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="qom-btn"
                          disabled={isMutating}
                          onClick={() =>
                            onReactivate(
                              member.queueOrganizationMembershipUniqueId,
                            )
                          }
                        >
                          {t("queueManage.reactivate")}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {dispatchers.length === 0 && (
                <tr>
                  <td
                    colSpan={canManage ? 4 : 3}
                    style={{
                      padding: "1.5rem",
                      textAlign: "center",
                      color: "#94a3b8",
                    }}
                  >
                    {t("queueManage.noQueueDispatchers")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {canManage && (
        <form className="qom-member-form" onSubmit={submitAdd}>
          <h3 className="qom-subcard-title">
            {t("queueManage.addQueueDispatcher")}
          </h3>
          <div className="qom-row-actions">
            <input
              className="qom-input"
              name="userUniqueId"
              value={userUniqueId}
              onChange={(event) => setUserUniqueId(event.target.value)}
              placeholder={t("queueManage.memberUserUniqueId")}
              aria-label={t("queueManage.memberUserUniqueId")}
            />
            <button type="submit" className="qom-btn" disabled={isMutating}>
              {t("queueManage.add")}
            </button>
          </div>
          {formError && <p className="qom-error-text">{formError}</p>}
        </form>
      )}
    </section>
  );
}

export default QueueDispatcherCrud;
