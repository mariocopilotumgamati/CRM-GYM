import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <main className="full-state">
      <Compass size={38} />
      <h1>Esta página no está disponible</h1>
      <p>Vuelve al dashboard para continuar en tu espacio de trabajo.</p>
      <Button asChild>
        <Link href="/dashboard">Ir al dashboard</Link>
      </Button>
    </main>
  );
}
