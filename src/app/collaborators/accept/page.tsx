import AcceptInvitation from "./AcceptInvitation";

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return <AcceptInvitation token={params.token ?? ""} />;
}
