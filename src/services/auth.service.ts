import { api } from "../lib/api";
import { OTP_ERROR_MESSAGE } from "../utils/parseError";
import {
  QUEUE_ORG_ADMIN_ROLE,
  type LoginResponse,
  type VerifyOtpResponse,
} from "../types/queue";

/**
 * Request a login OTP for an existing user.
 *
 * roleId/statusId are still sent for compatibility with the current backend:
 * loginUser filters UserRole by roleId when it is supplied, so asserting 11
 * would block a role-12 dispatcher. The backend MUST derive the role from the
 * authenticated session/UserRole instead of trusting this client value; remove
 * these fields only after that server-side change is deployed.
 */
export const requestLoginOtp = (phoneNumber: string) =>
  api.post<LoginResponse>("/user/loginUser", {
    phoneNumber,
    roleId: QUEUE_ORG_ADMIN_ROLE,
    statusId: 1,
  });

/**
 * Verify an OTP and receive a JWT. The OTP stays a 6-digit string — Number()
 * would strip leading zeroes (and silently coerce junk) before validation.
 * The backend must derive the role from the session/UserRole, not from the
 * client-supplied roleId still present here for compatibility.
 */
export const verifyOtp = (phoneNumber: string, OTP: string) => {
  const code = OTP.trim();
  if (!/^\d{6}$/.test(code)) {
    throw new Error(OTP_ERROR_MESSAGE);
  }
  return api.post<VerifyOtpResponse>("/user/verifyUserByOTP", {
    phoneNumber,
    roleId: QUEUE_ORG_ADMIN_ROLE,
    OTP: code,
  });
};

/**
 * Create a new user account (registration).
 *
 * roleId IS required here — this is the provisioning path that creates a queue
 * org admin, so the role is the thing being created, not something to infer.
 */
export const registerUser = (body: {
  fullName: string;
  phoneNumber: string;
  email?: string | null;
}) =>
  api.post<LoginResponse>("/user/createUser", {
    fullName: body.fullName,
    phoneNumber: body.phoneNumber,
    email: body.email || undefined,
    roleId: QUEUE_ORG_ADMIN_ROLE,
    statusId: 1,
    userRoleStatusDescription:
      "this role is used to manage queue organizations, drivers, and dispatches",
  });
