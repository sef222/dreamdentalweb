export default function ArabicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      dir="rtl"
      lang="ar"
      className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] overflow-x-clip"
      style={{
        fontFamily: "var(--font-arabic-sans), var(--font-sans), sans-serif",
      }}
    >
      {children}
    </div>
  );
}
