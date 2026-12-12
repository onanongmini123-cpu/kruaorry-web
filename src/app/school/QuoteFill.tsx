"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchMySchoolInfo, schoolDisplay } from "@/lib/memberSchool";

type School = { name: string; province: string } | null;

const QuoteFillContext = createContext<School>(null);

/** The member's own school (name + province) for the LINE quote message, or null. */
export function useQuoteSchool(): School {
  return useContext(QuoteFillContext);
}

/**
 * /school stays a static page: the server never checks who is looking. After it loads, a browser
 * that already holds a member session asks for that member's own school (091 my_school_info) and
 * the LINE quote buttons fill in "ชื่อโรงเรียน:" and "จังหวัด:". No session → no request at all.
 * Nothing else on the page changes, and no member counts are shown.
 */
export function QuoteFillProvider({ children }: { children: ReactNode }) {
  const [school, setSchool] = useState<School>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        if (!data.session || cancelled) return;
        const found = schoolDisplay(await fetchMySchoolInfo(supabase));
        if (!cancelled && found) setSchool(found);
      } catch {
        // Empty fields are the normal page; nothing to show.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return <QuoteFillContext.Provider value={school}>{children}</QuoteFillContext.Provider>;
}
