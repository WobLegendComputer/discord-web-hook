import { useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import WebhookSender from "@/pages/WebhookSender";

function App() {
  return (
    <>
      <WebhookSender />
      <Toaster richColors position="top-right" />
    </>
  );
}

export default App;
