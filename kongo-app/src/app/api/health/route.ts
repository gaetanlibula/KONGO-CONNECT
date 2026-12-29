export async function GET() {
  return Response.json(
    {
      application: 'KONGO CONNECT',
      status: 'ok'
    },
    {
      headers: {
        'Cache-Control': 'no-store'
      }
    }
  );
}
