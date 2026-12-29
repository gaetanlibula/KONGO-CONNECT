export default function Loading() {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-[#071426] text-white"
      role="status"
    >
      <div className="space-y-4 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#e5bb64] border-t-transparent" />
        <h2 className="font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h2>
        <p className="text-slate-400">
          Chargement...
        </p>
      </div>
    </main>
  );
}
