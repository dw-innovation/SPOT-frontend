import { LockClosedIcon, LockOpen1Icon } from "@radix-ui/react-icons";
import React from "react";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { CONSENT_TEXT } from "@/lib/consent";
import useConsentStore from "@/stores/useConsentStore";

import { useConsentAnswer } from "./ConsentGate";

/**
 * Withdraws or gives again the agreement to store what the user types, from
 * the menu, always in reach. From the change on, nothing is stored with text
 * (or text is stored again); what was stored before stays.
 */
const ConsentMenuItem = () => {
  const { agreed } = useConsentAnswer();
  const answer = useConsentStore((state) => state.answer);

  return (
    <DropdownMenuItem
      onClick={(e) => {
        e.preventDefault();
        answer(!agreed);
      }}
      aria-label={
        agreed
          ? `${CONSENT_TEXT.storedOn}. Select to stop storing.`
          : `${CONSENT_TEXT.storedOff}. Select to allow storing.`
      }
    >
      {agreed ? <LockOpen1Icon /> : <LockClosedIcon />}
      {agreed ? CONSENT_TEXT.storedOn : CONSENT_TEXT.storedOff}
    </DropdownMenuItem>
  );
};

export default ConsentMenuItem;
