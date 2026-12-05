"use client";

import React, { Suspense } from "react";
import { LoadingSpinner, ResetPasswordForm } from "../../reset-password/ResetPasswordForm";

export const dynamic = "force-dynamic";

/** Set a new password, in English (the reset e-mail's English link). /reset-password stays Thai. */
export default function EnglishResetPasswordPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ResetPasswordForm lang="en" />
    </Suspense>
  );
}
