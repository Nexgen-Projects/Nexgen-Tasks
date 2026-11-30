"use client";

import { useState } from "react";
import MobileHeader from "@/components/MobileHeader";
import Sidebar from "@/components/Sidebar";

interface MobileNavigationProps {
  mobileOnly?: boolean;
}

export default function MobileNavigation({
  mobileOnly = false,
}: MobileNavigationProps) {
  const [showSidebar, setShowSidebar] = useState(false);

  return (
    <>
      <MobileHeader onOpenSidebar={() => setShowSidebar(true)} />
      <Sidebar
        isOpen={showSidebar}
        onClose={() => setShowSidebar(false)}
        mobileOnly={mobileOnly}
      />
    </>
  );
}
