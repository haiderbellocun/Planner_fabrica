import { useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface AssigneePerson {
  id: string;
  full_name: string | null;
  email: string | null;
  cargo?: string | null;
  disabled?: boolean;
}

const ROLES = [
  { id: 'analistas', label: 'Analistas', test: (cargo: string) => /analista/i.test(cargo) },
  { id: 'gif', label: 'GIF', test: (cargo: string) => /\bgif\b/i.test(cargo) },
  { id: 'desarrolladores', label: 'Desarrolladores', test: (cargo: string) => /desarroll/i.test(cargo) },
  { id: 'presentadoras', label: 'Presentadoras de contenidos', test: (cargo: string) => /presentador/i.test(cargo) },
] as const;

type RoleId = (typeof ROLES)[number]['id'] | 'otros';
type FilterId = 'todos' | RoleId;

function roleOf(cargo: string | null | undefined): RoleId {
  const value = cargo ?? '';
  return ROLES.find((role) => role.test(value))?.id ?? 'otros';
}

function labelOf(person: AssigneePerson) {
  return person.full_name || person.email || 'Usuario';
}

interface AssigneeSelectProps {
  profiles: AssigneePerson[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  loading?: boolean;
  current?: AssigneePerson | null;
}

export function AssigneeSelect({ profiles, value, onChange, disabled, loading, current }: AssigneeSelectProps) {
  const [filter, setFilter] = useState<FilterId>('todos');

  const people = useMemo(() => {
    const list: AssigneePerson[] = profiles.map((person) => ({ ...person, disabled: false }));
    if (current && !list.some((person) => person.id === current.id)) {
      list.push({
        ...current,
        disabled: true,
        full_name: `${labelOf(current)} (deshabilitado)`,
      });
    }
    return list.sort((a, b) => labelOf(a).localeCompare(labelOf(b), 'es'));
  }, [profiles, current]);

  const groups = useMemo(() => {
    const buckets = new Map<RoleId, AssigneePerson[]>();
    for (const role of ROLES) buckets.set(role.id, []);
    buckets.set('otros', []);
    for (const person of people) buckets.get(roleOf(person.cargo))!.push(person);
    return buckets;
  }, [people]);

  const visibleRoles = filter === 'todos' ? ([...ROLES.map((role) => role.id), 'otros'] as RoleId[]) : [filter];
  const selected = value ? people.find((person) => person.id === value) : undefined;
  const selectedVisible = !selected || filter === 'todos' || roleOf(selected.cargo) === filter;
  const filters: { id: FilterId; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    ...ROLES.map((role) => ({ id: role.id as FilterId, label: role.label })),
    { id: 'otros', label: 'Otros' },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar responsables por rol">
        {filters.map((item) => {
          const count = item.id === 'todos' ? people.length : groups.get(item.id)?.length ?? 0;
          if (item.id === 'otros' && count === 0) return null;
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-medium',
                active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              {item.label}
              <span className="ml-1 tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>
      <Select value={value || 'unassigned'} onValueChange={(next) => onChange(next === 'unassigned' ? '' : next)} disabled={disabled || loading}>
        <SelectTrigger>
          <SelectValue placeholder={loading ? 'Cargando...' : 'Seleccionar responsable'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="unassigned">Sin asignar</SelectItem>
          {selected && !selectedVisible && (
            <SelectItem value={selected.id} disabled={selected.disabled}>
              {labelOf(selected)}
            </SelectItem>
          )}
          {visibleRoles.map((roleId) => {
            const members = groups.get(roleId) ?? [];
            if (members.length === 0) return null;
            const label = ROLES.find((role) => role.id === roleId)?.label ?? 'Otros';
            return (
              <SelectGroup key={roleId}>
                <SelectLabel>{label}</SelectLabel>
                {members.map((person) => (
                  <SelectItem key={person.id} value={person.id} disabled={person.disabled}>
                    {labelOf(person)}
                  </SelectItem>
                ))}
              </SelectGroup>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}
