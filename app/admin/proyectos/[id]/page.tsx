import { Fragment, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  ExternalLink,
  HardDrive,
  KeyRound,
  Receipt,
} from "lucide-react";
import { FaGithub } from "react-icons/fa6";

import { deletePayment } from "@/lib/admin/actions/payments/actions";
import { CredentialDialog } from "@/components/admin/dialogs/credential-dialog";
import { CredentialViewDialog } from "@/components/admin/dialogs/credential-view-dialog";
import { CreateFolderDialog } from "@/components/admin/dialogs/folder-dialog";
import { ProjectDialog } from "@/components/admin/dialogs/project-dialog";
import {
  EditPaymentDialog,
  ReceivableDialog,
} from "@/components/admin/dialogs/receivable-dialog";
import {
  AccountStatementDialog,
  PaymentReceiptMenu,
} from "@/components/admin/dialogs/receipt-dialogs";
import { TaskDialog } from "@/components/admin/dialogs/task-dialog";
import { ProjectMeetingsPanel } from "@/components/admin/project-meetings-panel";
import { ProjectTeam } from "@/components/admin/project-team";
import { ProjectFeeCard } from "@/components/admin/finance/project-fee-card";
import { currentMonthKey } from "@/lib/admin/finance/period";
import { projectScope, requireProjectAccess } from "@/lib/auth/guards";
import { ConfirmActionButton } from "@/components/admin/finance/confirm-action-button";
import { HitoRow } from "@/components/admin/finance/hito-row";
import { ProjectExpensesPanel } from "@/components/admin/finance/project-expenses-panel";
import { TableSkeleton } from "@/components/admin/skeletons";
import { TaskTitleEditor } from "@/components/admin/task-title-editor";
import { CommentSection } from "@/components/admin/comment-section";
import { DriveUploader } from "@/components/admin/drive-uploader";
import { DriveView } from "@/components/admin/drive-view";
import { ProjectAvatar } from "@/components/admin/entity-avatar";
import { StatusBadge } from "@/components/admin/status-badge";
import { TaskCheckbox } from "@/components/admin/task-checkbox";
import {
  forCredentialDialog,
  forDriveViewFile,
  forDriveViewFolder,
  forProjectDialog,
  forTaskDialog,
} from "@/lib/admin/serialize";
import prisma from "@/lib/db/prisma";
import { describeReceivable } from "@/lib/admin/receivable-progress";
import {
  dateOnlyParts,
  formatCurrency,
  formatDateOnly,
} from "@/lib/admin/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { AreaTabs } from "@/components/admin/area-nav";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const priorityColor: Record<string, string> = {
  URGENT: "text-destructive border-destructive/30 bg-destructive/10",
  HIGH: "text-orange-600 border-orange-300 bg-orange-50 dark:text-orange-400 dark:border-orange-800 dark:bg-orange-950",
  MEDIUM:
    "text-blue-600 border-blue-300 bg-blue-50 dark:text-blue-400 dark:border-blue-800 dark:bg-blue-950",
  LOW: "text-muted-foreground border-border bg-muted/30",
};

const priorityLabel: Record<string, string> = {
  URGENT: "Urgente",
  HIGH: "Alta",
  MEDIUM: "Media",
  LOW: "Baja",
};

const priorityOrder: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

async function getDriveBreadcrumb(folderId: string | null) {
  const crumbs: Array<{ id: string; name: string }> = [];
  let cur: string | null = folderId;
  while (cur) {
    const f = await prisma.driveFolder.findUnique({
      where: { id: cur },
      select: { id: true, name: true, parentId: true },
    });
    if (!f) break;
    crumbs.unshift({ id: f.id, name: f.name });
    cur = f.parentId;
  }
  return crumbs;
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; folder?: string }>;
}) {
  const { id } = await params;
  const { tab, folder: driveFolderParam } = await searchParams;
  // A project the user may not see does not exist for them (404).
  const user = await requireProjectAccess(id);
  const isAdmin = user.role === "ADMIN";

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      client: true,
      tasks: {
        orderBy: [{ status: "asc" }, { priority: "asc" }, { dueDate: "asc" }],
        include: { assignee: { select: { id: true, name: true, email: true } } },
      },
      members: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, name: true, email: true, active: true } } },
      },
      meetings: {
        orderBy: { startsAt: "desc" },
        take: 30,
      },
      // The running fee first, else the latest one.
      fees: {
        orderBy: [{ active: "desc" }, { createdAt: "desc" }],
        take: 1,
      },
      receivables: {
        include: {
          client: true,
          invoice: { select: { id: true, invoiceNumber: true, status: true } },
          payments: {
            select: { paidAt: true },
            orderBy: { paidAt: "desc" },
            take: 1,
          },
        },
        // Payment schedule order: by expected date, undated ones last.
        orderBy: [
          { dueDate: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
        ],
      },
      credentials: {
        include: { client: true, project: true },
        orderBy: { updatedAt: "desc" },
      },
      comments: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true, email: true } } },
      },
      _count: { select: { files: true, expenses: true } },
    },
  });

  if (!project) notFound();

  const [clients, projects, clientCtxCreate, projectPayments, admins, collaborators] =
    await Promise.all([
      prisma.client.findMany({
        // A collaborator only ever picks this project's client.
        where: isAdmin ? {} : { id: project.clientId ?? "" },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.project.findMany({
        where: projectScope(user),
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      // Invoice context: open receivables for this project's client
      isAdmin && project.clientId
        ? prisma.client.findUnique({
            where: { id: project.clientId },
            select: {
              id: true,
              name: true,
              projects: {
                orderBy: { name: "asc" },
                select: { id: true, name: true },
              },
              receivables: {
                where: { invoiceId: null, status: { notIn: ["CANCELLED"] } },
                orderBy: { createdAt: "desc" },
                select: {
                  id: true,
                  title: true,
                  projectId: true,
                  amount: true,
                },
              },
            },
          })
        : Promise.resolve(null),
      prisma.payment.findMany({
        // Nothing of the project's money reaches a collaborator.
        where: isAdmin ? { receivable: { projectId: id } } : { id: { in: [] } },
        orderBy: { paidAt: "desc" },
        include: {
          receivable: {
            select: {
              id: true,
              title: true,
              invoice: {
                select: { id: true, invoiceNumber: true, status: true },
              },
            },
          },
        },
      }),
      // Admins see every project without being members: they can take tasks.
      prisma.user.findMany({
        where: { role: "ADMIN", active: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, email: true },
      }),
      isAdmin
        ? prisma.user.findMany({
            where: { role: "COLLABORATOR" },
            orderBy: { name: "asc" },
            select: { id: true, name: true, email: true, active: true },
          })
        : Promise.resolve([]),
    ]);
  const team = [
    ...admins,
    ...project.members.filter((m) => m.user.active).map((m) => m.user),
  ];
  const assignees = team.map((u) => ({ id: u.id, name: u.name ?? u.email }));
  const invoiceCtxCreate = clientCtxCreate
    ? [
        {
          ...clientCtxCreate,
          receivables: clientCtxCreate.receivables.map((r) => ({
            id: r.id,
            title: r.title,
            projectId: r.projectId,
            amount: r.amount.toString(),
          })),
        },
      ]
    : [];

  // Drive data — contextual folder navigation
  // Only folders of this project: the param must not open someone else's.
  const driveFolder = driveFolderParam
    ? await prisma.driveFolder.findFirst({
        where: { id: driveFolderParam, projectId: id },
        select: { id: true },
      })
    : null;
  const driveFolderId = driveFolder?.id ?? null;
  const driveFolderBase = `/admin/proyectos/${id}?tab=archivos`;

  const [driveFiles, driveFolders, driveBreadcrumb] = await Promise.all([
    prisma.driveFile.findMany({
      where: driveFolderId
        ? { folderId: driveFolderId }
        : { projectId: id, folderId: null },
      orderBy: { name: "asc" },
      include: {
        client: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
    }),
    prisma.driveFolder.findMany({
      where: driveFolderId
        ? { parentId: driveFolderId }
        : { projectId: id, parentId: null },
      orderBy: { name: "asc" },
      include: {
        client: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
        _count: { select: { children: true, files: true } },
      },
    }),
    getDriveBreadcrumb(driveFolderId),
  ]);

  const pendingTasks = project.tasks
    .filter((t) => t.status !== "DONE")
    .sort(
      (a, b) =>
        (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2),
    );
  const doneTasks = project.tasks.filter((t) => t.status === "DONE");
  const progress = project.tasks.length
    ? Math.round((doneTasks.length / project.tasks.length) * 100)
    : 0;

  const pendingBalance = project.receivables.reduce(
    (sum, r) => sum + Math.max(0, Number(r.amount) - Number(r.paidAmount) - Number(r.withheldAmount)),
    0,
  );

  const paymentsByMonth: Record<
    string,
    { key: string; total: number; payments: typeof projectPayments }
  > = {};
  for (const payment of projectPayments) {
    const { year, month } = dateOnlyParts(payment.paidAt);
    const key = `${MONTH_NAMES[month]} ${year}`;
    if (!paymentsByMonth[key])
      paymentsByMonth[key] = { key, total: 0, payments: [] };
    paymentsByMonth[key].payments.push(payment);
    paymentsByMonth[key].total += Number(payment.amount);
  }
  const projectPaymentGroups = Object.values(paymentsByMonth);
  const projectPaymentsTotal = projectPayments.reduce(
    (s, p) => s + Number(p.amount),
    0,
  );

  // Milestone plan progress. Withholdings settle a balance like a payment, so
  // "collected" is what is no longer owed; cancelled milestones don't count.
  const hitoTotals = project.receivables.reduce(
    (acc, r) => {
      const d = describeReceivable(r);
      if (d.phase === "cancelled") return acc;
      acc.count += 1;
      acc.total += d.amount;
      acc.collected += d.amount - d.remaining;
      if (d.isOpen) {
        acc.open += 1;
        acc.pending += d.remaining;
      }
      return acc;
    },
    { count: 0, total: 0, collected: 0, pending: 0, open: 0 },
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="rounded-lg border-blue-100 bg-blue-50/40 dark:border-blue-900/40 dark:bg-blue-950/20">
        <CardContent className="p-4 sm:p-5">
          <div className="flex gap-3 sm:gap-4">
            <ProjectAvatar
              name={project.name}
              size="md"
              className="mt-0.5 shrink-0 sm:size-14 sm:text-lg"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              {/* Badges + acciones inline */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge value={project.status} />
                  {project.client ? (
                    isAdmin ? (
                      <Link
                        href={`/admin/clientes/${project.client.id}`}
                        className="text-xs text-muted-foreground underline-offset-4 hover:underline"
                      >
                        {project.client.name}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {project.client.name}
                      </span>
                    )
                  ) : null}
                  {project.stack ? (
                    <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                      {project.stack}
                    </span>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {project.repositoryUrl ? (
                    <>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="size-8 sm:hidden"
                      >
                        <Link href={project.repositoryUrl} target="_blank">
                          <FaGithub className="size-4" />
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="hidden sm:inline-flex"
                      >
                        <Link href={project.repositoryUrl} target="_blank">
                          <FaGithub className="size-4" />
                          Repo
                        </Link>
                      </Button>
                    </>
                  ) : null}
                  {project.productionUrl ? (
                    <>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="size-8 sm:hidden"
                      >
                        <Link href={project.productionUrl} target="_blank">
                          <ExternalLink className="size-4" />
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="hidden sm:inline-flex"
                      >
                        <Link href={project.productionUrl} target="_blank">
                          <ExternalLink className="size-4" />
                          Live
                        </Link>
                      </Button>
                    </>
                  ) : null}
                  {isAdmin && project.client ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/facturas/nueva?proyecto=${project.id}`}>
                        <Receipt className="size-4" />
                        Facturar
                      </Link>
                    </Button>
                  ) : null}
                  {isAdmin && project.client ? (
                    <AccountStatementDialog
                      client={{
                        id: project.client.id,
                        name: project.client.name,
                        email: project.client.billingEmail ?? project.client.email,
                      }}
                      project={{ id: project.id, name: project.name }}
                    />
                  ) : null}
                  {isAdmin ? (
                    <ProjectDialog
                      project={forProjectDialog(project)}
                      clients={clients}
                    />
                  ) : null}
                </div>
              </div>
              {/* Nombre */}
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {project.name}
              </h1>
              {/* Descripción */}
              {project.description ? (
                <p className="line-clamp-2 max-w-2xl text-sm text-muted-foreground sm:line-clamp-none">
                  {project.description}
                </p>
              ) : null}
              {/* Meta pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {isAdmin && project.budget ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-background/70 px-2.5 py-0.5 text-xs ring-1 ring-border">
                    <span className="text-muted-foreground">Presupuesto</span>
                    <span className="font-semibold text-foreground">
                      {formatCurrency(project.budget.toString())}
                    </span>
                  </span>
                ) : null}
                {project.dueDate ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-background/70 px-2.5 py-0.5 text-xs ring-1 ring-border">
                    <CalendarDays className="size-3 text-muted-foreground" />
                    <span className="font-medium">
                      {formatDateOnly(project.dueDate)}
                    </span>
                  </span>
                ) : null}
                {isAdmin && pendingBalance > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:ring-amber-800">
                    {formatCurrency(pendingBalance.toFixed(2))} por cobrar
                  </span>
                ) : null}
                {project.tasks.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-background/70 px-2.5 py-0.5 text-xs ring-1 ring-border">
                    <span className="font-semibold text-foreground">
                      {doneTasks.length}/{project.tasks.length}
                    </span>
                    <span className="text-muted-foreground">tareas</span>
                  </span>
                ) : null}
              </div>
              {/* Equipo */}
              <ProjectTeam
                projectId={id}
                editable={isAdmin}
                members={project.members.map((m) => ({
                  id: m.user.id,
                  name: m.user.name ?? m.user.email,
                  active: m.user.active,
                }))}
                candidates={collaborators.map((c) => ({
                  id: c.id,
                  name: c.name ?? c.email,
                  active: c.active,
                }))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <AreaTabs
        initial={tab ?? "tareas"}
        items={[
          { key: "tareas", label: "Tareas", count: project.tasks.length },
          { key: "notas", label: "Notas", count: project.comments.length },
          { key: "archivos", label: "Archivos", count: project._count.files },
          { key: "reuniones", label: "Reuniones", count: project.meetings.length },
          ...(isAdmin
            ? [
                { key: "pagos", label: "Pagos", count: project.receivables.length },
                { key: "egresos", label: "Egresos", count: project._count.expenses },
              ]
            : []),
          { key: "credenciales", label: "Credenciales", count: project.credentials.length },
        ]}
        panels={{
          tareas: (
          <Card className="rounded-lg">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CardTitle>Tareas</CardTitle>
                  {project.tasks.length > 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {doneTasks.length}/{project.tasks.length} completadas
                    </span>
                  ) : null}
                </div>
                <TaskDialog
                  projects={projects}
                  mode="create"
                  fixedProjectId={id}
                  assignees={assignees}
                />
              </div>
              {project.tasks.length > 0 ? (
                <Progress value={progress} className="mt-2 h-1.5" />
              ) : null}
            </CardHeader>
            <CardContent className="p-0">
              {project.tasks.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  No hay tareas aún.{" "}
                  <span className="text-foreground">Crea la primera.</span>
                </div>
              ) : (
                <div className="divide-y">
                  {pendingTasks.map((task) => {
                    const isOverdue =
                      task.dueDate &&
                      new Date(task.dueDate) < new Date() &&
                      task.status !== "DONE";
                    return (
                      <div
                        key={task.id}
                        className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                      >
                        <TaskCheckbox id={task.id} done={false} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <TaskTitleEditor
                                id={task.id}
                                title={task.title}
                                done={false}
                              />
                              {task.description ? (
                                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {task.description}
                                </div>
                              ) : null}
                            </div>
                            <div className="shrink-0 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                              <TaskDialog
                                task={forTaskDialog(task)}
                                projects={projects}
                                fixedProjectId={id}
                                assignees={assignees}
                              />
                            </div>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-xs",
                                priorityColor[task.priority] ?? "",
                              )}
                            >
                              {priorityLabel[task.priority]}
                            </span>
                            {task.assignee ? (
                              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                {task.assignee.name ?? task.assignee.email}
                              </span>
                            ) : null}
                            {task.dueDate ? (
                              <span
                                className={cn(
                                  "text-xs",
                                  isOverdue
                                    ? "font-medium text-destructive"
                                    : "text-muted-foreground",
                                )}
                              >
                                {formatDateOnly(task.dueDate)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {doneTasks.length > 0 ? (
                    <>
                      <div className="flex items-center gap-3 px-5 py-2">
                        <Separator className="flex-1" />
                        <span className="text-xs text-muted-foreground">
                          {doneTasks.length} completada
                          {doneTasks.length !== 1 ? "s" : ""}
                        </span>
                        <Separator className="flex-1" />
                      </div>
                      {doneTasks.map((task) => (
                        <div
                          key={task.id}
                          className="group flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-muted/20"
                        >
                          <TaskCheckbox id={task.id} done={true} />
                          <div className="min-w-0 flex-1">
                            <TaskTitleEditor
                              id={task.id}
                              title={task.title}
                              done={true}
                            />
                          </div>
                          <div className="transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                            <TaskDialog
                              task={forTaskDialog(task)}
                              projects={projects}
                              fixedProjectId={id}
                              assignees={assignees}
                            />
                          </div>
                        </div>
                      ))}
                    </>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
          ),
          notas: (
          <Card className="rounded-lg">
            <CardContent className="p-5">
              <CommentSection
                comments={project.comments.map((c) => ({
                  id: c.id,
                  body: c.body,
                  createdAt: c.createdAt.toISOString(),
                  authorName: c.author ? (c.author.name ?? c.author.email) : null,
                  canDelete: isAdmin || c.authorId === user.id,
                }))}
                projectId={id}
              />
            </CardContent>
          </Card>
          ),
          archivos: (
          <div className="space-y-3">
            {/* Drive breadcrumb */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <HardDrive className="size-3.5" />
              <Link
                href={`/admin/proyectos/${id}?tab=archivos`}
                className={
                  driveBreadcrumb.length === 0
                    ? "font-medium text-foreground"
                    : "hover:text-foreground"
                }
              >
                Archivos
              </Link>
              {driveBreadcrumb.map((crumb, i) => (
                <Fragment key={crumb.id}>
                  <ChevronRight className="size-3.5 shrink-0" />
                  <Link
                    href={`${driveFolderBase}&folder=${crumb.id}`}
                    className={
                      i === driveBreadcrumb.length - 1
                        ? "max-w-48 truncate font-medium text-foreground"
                        : "max-w-32 truncate hover:text-foreground"
                    }
                  >
                    {crumb.name}
                  </Link>
                </Fragment>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2">
              <CreateFolderDialog parentId={driveFolderId} projectId={id} />
              <DriveUploader folderId={driveFolderId} projectId={id} />
            </div>

            <DriveView
              folders={driveFolders.map(forDriveViewFolder)}
              files={driveFiles.map(forDriveViewFile)}
              clients={clients}
              projects={projects}
              folderBase={driveFolderBase}
            />
          </div>
          ),
          reuniones: (
            <ProjectMeetingsPanel
              projectId={id}
              clients={clients}
              hideClient={!isAdmin}
              meetings={project.meetings.map((m) => ({
                id: m.id,
                title: m.title,
                clientId: m.clientId,
                projectId: m.projectId,
                startsAt: m.startsAt.toISOString(),
                endsAt: m.endsAt.toISOString(),
                meetLink: m.meetLink,
                notes: m.notes,
                status: m.status,
              }))}
            />
          ),
          ...(isAdmin ? {
          pagos: (
          <div className="space-y-5">
            <ProjectFeeCard
              projectId={id}
              fee={project.fees[0] ?? null}
              hasClient={Boolean(project.clientId)}
              defaultStartDate={`${currentMonthKey()}-01`}
            />
            {/* Hitos card */}
            <section className="rounded-2xl border bg-card">
              <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold">Hitos</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {hitoTotals.count === 0
                      ? "Plan de cobros del proyecto."
                      : `Cobrado ${formatCurrency(hitoTotals.collected.toFixed(2))} de ${formatCurrency(hitoTotals.total.toFixed(2))} · ${hitoTotals.open === 0 ? "todo cobrado" : `${hitoTotals.open} por cobrar (${formatCurrency(hitoTotals.pending.toFixed(2))})`}`}
                  </p>
                </div>
                <ReceivableDialog
                  clients={clients}
                  projects={projects}
                  mode="create"
                  fixedClientId={project.client?.id ?? undefined}
                  fixedProjectId={id}
                />
              </div>
              {hitoTotals.total > 0 ? (
                <div className="px-5 pt-3">
                  <Progress
                    value={(hitoTotals.collected / hitoTotals.total) * 100}
                    className="h-1.5 [&>[data-slot=progress-indicator]]:bg-emerald-500"
                    aria-label="Avance de cobro"
                  />
                </div>
              ) : null}
              {project.receivables.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                  Sin hitos de cobro. Agrega uno por cada pago que esperas
                  (anticipo, avance, entrega final) con su fecha esperada.
                </p>
              ) : (
                <div className="divide-y pt-1 pb-1">
                  {project.receivables.map((r) => (
                    <HitoRow
                      key={r.id}
                      item={r}
                      clients={clients}
                      projects={projects}
                      invoiceCtx={invoiceCtxCreate}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Pagos registrados */}
            <div className="space-y-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                  Pagos registrados
                </h3>
                {projectPaymentsTotal > 0 ? (
                  <span className="text-sm text-muted-foreground">
                    Total cobrado:{" "}
                    <span className="font-semibold text-emerald-600">
                      {formatCurrency(projectPaymentsTotal.toFixed(2))}
                    </span>
                  </span>
                ) : null}
              </div>

              {projectPaymentGroups.length === 0 ? (
                <Card className="rounded-lg">
                  <CardContent className="py-12 text-center text-sm text-muted-foreground">
                    Sin pagos registrados aún.
                  </CardContent>
                </Card>
              ) : (
                projectPaymentGroups.map((group) => (
                  <Card key={group.key} className="rounded-lg">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">{group.key}</CardTitle>
                        <span className="text-sm font-semibold text-emerald-600">
                          {formatCurrency(group.total.toFixed(2))}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="pl-5">Hito</TableHead>
                              <TableHead>Método</TableHead>
                              <TableHead>Referencia</TableHead>
                              <TableHead className="text-right">
                                Monto
                              </TableHead>
                              <TableHead>Factura</TableHead>
                              <TableHead className="pr-5">Fecha</TableHead>
                              <TableHead className="pr-5 text-right" />
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {group.payments.map((payment) => (
                              <TableRow key={payment.id}>
                                <TableCell className="pl-5 font-medium">
                                  {payment.receivable.title}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {payment.method ?? (
                                    <span className="italic opacity-40">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {payment.reference ?? (
                                    <span className="italic opacity-40">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-medium text-emerald-600">
                                  {formatCurrency(payment.amount.toString())}
                                </TableCell>
                                <TableCell>
                                  {payment.receivable.invoice ? (
                                    <Link
                                      href={`/admin/facturas/${payment.receivable.invoice.id}`}
                                      className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-400"
                                    >
                                      {payment.receivable.invoice
                                        .invoiceNumber ?? "Factura"}
                                      {payment.receivable.invoice.status ===
                                      "PAID"
                                        ? " ✓"
                                        : ""}
                                    </Link>
                                  ) : (
                                    <span className="italic text-xs opacity-40">
                                      —
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {formatDateOnly(payment.paidAt)}
                                </TableCell>
                                <TableCell className="pr-5 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    {project.client ? (
                                      <PaymentReceiptMenu
                                        payment={{
                                          id: payment.id,
                                          folio: payment.receiptFolio,
                                          receivableTitle:
                                            payment.receivable.title,
                                          clientName: project.client.name,
                                          clientEmail:
                                            project.client.billingEmail ??
                                            project.client.email,
                                        }}
                                      />
                                    ) : null}
                                    <EditPaymentDialog
                                      payment={{
                                        id: payment.id,
                                        amount: payment.amount.toString(),
                                        paidAt: payment.paidAt.toISOString(),
                                        method: payment.method,
                                        reference: payment.reference,
                                        notes: payment.notes,
                                        receivableTitle:
                                          payment.receivable.title,
                                      }}
                                    />
                                    <ConfirmActionButton
                                      icon="trash"
                                      compact
                                      title="Eliminar pago"
                                      description={`¿Eliminar el pago de ${formatCurrency(payment.amount.toString())}? El saldo del hito se recalculará.`}
                                      confirmLabel="Eliminar"
                                      destructive
                                      successMessage="Pago eliminado."
                                      action={deletePayment.bind(
                                        null,
                                        payment.id,
                                      )}
                                    />
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
          ),
          egresos: (
          <Suspense fallback={<TableSkeleton rows={4} cols={6} />}>
            <ProjectExpensesPanel projectId={id} />
          </Suspense>
          ),
          } : {}),
          credenciales: (
          <Card className="rounded-lg">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="size-4" />
                  Credenciales
                </CardTitle>
                <CredentialDialog
                  clients={clients}
                  projects={projects}
                  mode="create"
                  fixedClientId={project.client?.id ?? undefined}
                  fixedProjectId={id}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0 pb-3">
              {project.credentials.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                  Sin credenciales registradas.
                </p>
              ) : (
                <div className="divide-y">
                  {project.credentials.map((cred) => (
                    <div
                      key={cred.id}
                      className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/30"
                    >
                      <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">
                            {cred.title}
                          </span>
                          <StatusBadge value={cred.kind} />
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {cred.url ? (
                            <a
                              href={cred.url}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:text-foreground hover:underline"
                            >
                              {cred.url}
                            </a>
                          ) : null}
                          {cred.username ? ` · ${cred.username}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                        <CredentialViewDialog
                          credential={{
                            id: cred.id,
                            title: cred.title,
                            kind: cred.kind,
                            url: cred.url,
                            username: cred.username,
                            accessMethod: cred.accessMethod,
                            secretPreview: cred.secretPreview,
                            notes: cred.notes,
                          }}
                        />
                        <CredentialDialog
                          credential={forCredentialDialog(cred)}
                          clients={clients}
                          projects={projects}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          ),
        }}
      />
    </div>
  );
}
