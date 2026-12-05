"use client";

import React, { Suspense } from "react";
import { LoginForm } from "../../login/LoginForm";

export const dynamic = "force-dynamic";

/** The sign-in / sign-up page in English (ครูเลือก 5 ธ.ค.: ใช้ได้ทั่วโลก ขั้น 5). /login stays Thai. */
export default function EnglishLoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading...</div>}>
      <LoginForm lang="en" />
    </Suspense>
  );
}
