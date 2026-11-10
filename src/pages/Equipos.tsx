import { CardGridSkeleton, StatTilesSkeleton } from '@/components/shared/Skeletons';
import { EmptyState, ErrorState, RefetchError } from '@/components/shared/StoryUI';
import { PageHeader } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Pencil, CalendarDays } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipos } from '@/hooks/useEquipos';
import { useProfiles } from '@/hooks/useProfiles';
import { EditEquipoDialog } from '@/components/equipos/EditEquipoDialog';
import { StatTile } from '@/components/shared/StoryUI';
import type { Equipo } from '@/types/database';

export default function Equipos() {
  const navigate = useNavigate();
  const { isProjectLeader } = useAuth();
  const { data: equiposData, isLoading, isError, error, refetch, isFetching } = useEquipos();
  const equipos = equiposData ?? [];
  const { data: profilesData, isError: profilesError } = useProfiles();
  const profiles = profilesData ?? [];
  // Si no se pudo leer la lista de personas, «sin equipo» no se puede calcular: no se muestra un 0 engañoso.
  const unassignedUnknown = profilesError && profilesData === undefined;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedEquipo, setSelectedEquipo] = useState<Equipo | null>(null);

  const assignedProfileIds = new Set(equipos.flatMap((e) => e.members.map((m) => m.profile_id)));
  const unassignedProfiles = profiles
    .filter((p) => !assignedProfileIds.has(p.id))
    .sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''));
  const analistasEquipo = equipos.find((e) => e.name === 'Analistas');
  const analistasMembers = [...(analistasEquipo?.members ?? [])].sort((a, b) =>
    (a.full_name ?? '').localeCompare(b.full_name ?? '', 'es')
  );
  const equiposVisibles = equipos.filter((e) => e.id !== analistasEquipo?.id && e.name !== 'Equipo nuevo');
  const equiposEnPantalla = equipos.filter((e) => e.name !== 'Equipo nuevo');

  const handleEdit = (equipo: Equipo) => {
    setSelectedEquipo(equipo);
    setDialogOpen(true);
  };

  return (
    <div className="page-container space-y-6">
      <PageHeader
        icon={Users}
        title="Equipos"
        description="Gestiona los equipos de trabajo: nombre, color y miembros."
        className="mb-0 md:mb-0"
      />

      {isError && equiposData !== undefined && <RefetchError error={error} onRetry={() => refetch()} retrying={isFetching} />}
      {isLoading ? (
        <div className="space-y-6">
          <StatTilesSkeleton count={4} />
          <CardGridSkeleton count={3} />
        </div>
      ) : isError && equiposData === undefined ? (
        <ErrorState message="No se pudieron cargar los equipos." error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : equipos.length === 0 ? (
        <EmptyState
          icon={Users}
          message="Aún no hay equipos creados."
        />
      ) : (
        <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatTile label="Equipos formados" value={`${equiposEnPantalla.filter((e) => e.members.length > 0).length}/${equiposEnPantalla.length}`} />
          <StatTile label="Personas asignadas" value={equipos.reduce((s, e) => s + e.members.length, 0)} />
          <StatTile
            label="Sin miembros"
            value={equiposEnPantalla.filter(e => e.members.length === 0).length}
            pill={equiposEnPantalla.some(e => e.members.length === 0) ? { tone: 'warning', label: 'Pendiente' } : { tone: 'good', label: 'Completo' }}
          />
          <StatTile
            label="Personas sin equipo"
            value={unassignedUnknown ? '—' : unassignedProfiles.length}
            pill={unassignedUnknown ? undefined : unassignedProfiles.length > 0 ? { tone: 'warning', label: 'Pendiente' } : { tone: 'good', label: 'Completo' }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="overflow-hidden">
            <CardContent className="p-0">
              <div
                style={{ borderLeft: '4px solid #0D9488' }}
                className="p-4 space-y-3 cursor-pointer"
                onClick={() => analistasEquipo && navigate(`/equipos/${analistasEquipo.id}/plan`)}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium truncate">Analistas</h3>
                  <div className="flex items-center shrink-0" onClick={(event) => event.stopPropagation()}>
                    <Button aria-label="Ver plan semanal de analistas"
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => analistasEquipo && navigate(`/equipos/${analistasEquipo.id}/plan`)}
                      title="Ver plan semanal"
                    >
                      <CalendarDays className="h-4 w-4" />
                    </Button>
                    {isProjectLeader && analistasEquipo && (
                      <Button aria-label="Editar equipo"
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => handleEdit(analistasEquipo)}
                        title="Editar equipo"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
                {analistasMembers.length > 0 ? (
                  <div className="flex items-center -space-x-2">
                    {analistasMembers.slice(0, 6).map((m) => (
                      <Avatar key={m.id} className="h-7 w-7 ring-2 ring-white" title={m.full_name ?? ''}>
                        <AvatarImage src={m.avatar_url || undefined} />
                        <AvatarFallback className="text-2xs font-semibold bg-primary/20 text-primary">
                          {m.full_name?.charAt(0) ?? '?'}
                        </AvatarFallback>
                      </Avatar>
                    ))}
                    {analistasMembers.length > 6 && (
                      <div className="h-7 w-7 rounded-full ring-2 ring-white bg-muted flex items-center justify-center text-2xs font-semibold text-muted-foreground">
                        +{analistasMembers.length - 6}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Sin miembros asignados</p>
                )}
              </div>
            </CardContent>
          </Card>
          {equiposVisibles.map((equipo) => (
            <Card key={equipo.id} className="overflow-hidden">
              <CardContent className="p-0">
                <div
                  style={{ borderLeft: `4px solid ${equipo.color}` }}
                  className="p-4 space-y-3 cursor-pointer"
                  onClick={() => navigate(`/equipos/${equipo.id}/plan`)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium truncate">{equipo.name}</h3>
                    <div className="flex items-center shrink-0" onClick={(event) => event.stopPropagation()}>
                      <Button aria-label="Ver plan semanal"
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => navigate(`/equipos/${equipo.id}/plan`)}
                        title="Ver plan semanal"
                      >
                        <CalendarDays className="h-4 w-4" />
                      </Button>
                      {isProjectLeader && (
                        <Button aria-label="Editar equipo"
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => handleEdit(equipo)}
                          title="Editar equipo"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {equipo.members.length > 0 ? (
                    <div className="flex items-center -space-x-2">
                      {equipo.members.slice(0, 6).map((m) => (
                        <Avatar key={m.id} className="h-7 w-7 ring-2 ring-white" title={m.full_name ?? ''}>
                          <AvatarImage src={m.avatar_url || undefined} />
                          <AvatarFallback className="text-2xs font-semibold bg-primary/20 text-primary">
                            {m.full_name?.charAt(0) ?? '?'}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                      {equipo.members.length > 6 && (
                        <div className="h-7 w-7 rounded-full ring-2 ring-white bg-muted flex items-center justify-center text-2xs font-semibold text-muted-foreground">
                          +{equipo.members.length - 6}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Sin miembros asignados</p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {unassignedProfiles.length > 0 && (
          <Card>
            <CardContent className="p-4">
              <h3 className="font-medium mb-3">Personas sin equipo ({unassignedProfiles.length})</h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {unassignedProfiles.map((p) => (
                  <div key={p.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-border">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={p.avatar_url || undefined} />
                      <AvatarFallback className="text-2xs font-semibold bg-muted text-muted-foreground">
                        {p.full_name?.charAt(0) ?? '?'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm truncate">{p.full_name ?? p.email}</p>
                      {p.cargo && <p className="text-xs text-muted-foreground truncate">{p.cargo}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
        </>
      )}

      <EditEquipoDialog
        equipo={selectedEquipo}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setSelectedEquipo(null);
        }}
      />
    </div>
  );
}
