"use client";

import { createContext, useContext } from "react";

/**
 * True when the signed-in account is the read-only demo user. Edit/upload/
 * delete controls hide themselves; enforcement lives in server actions and
 * Postgres (migration 0013), this is presentation only.
 */
const ReadOnlyContext = createContext(false);

export function ReadOnlyProvider({
  readOnly,
  children,
}: {
  readOnly: boolean;
  children: React.ReactNode;
}) {
  return (
    <ReadOnlyContext.Provider value={readOnly}>
      {children}
    </ReadOnlyContext.Provider>
  );
}

export function useReadOnly(): boolean {
  return useContext(ReadOnlyContext);
}
