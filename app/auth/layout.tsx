import { ModeToggle } from "@/components/mode-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="fixed bottom-6 right-6 z-50"><ModeToggle /></div>
      {children}
    </>
  );
}
