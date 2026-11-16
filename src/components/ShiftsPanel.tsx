import { useState } from "react";
import { PlanView } from "@/components/PlanView";
import { ShiftDialog } from "@/components/ShiftDialog";
import { inDept, useDepartments, usePlanData, type Shift } from "@/lib/data";

const EPOCH = new Date(2000, 0, 1);
const FAR = new Date(2000, 0, 2);

/** Editable shift plan with the add/edit shift window. */
export function ShiftsPanel({ allowed, lockDept, canClear }: { allowed?: string[] | undefined; lockDept?: string | undefined; canClear?: boolean }) {
  const { employees: all, absences, custom } = usePlanData(EPOCH, FAR);
  const deps = useDepartments();
  const scope = lockDept ? [lockDept] : allowed;
  const employees = scope ? all.filter((e) => scope.some((id) => inDept(e, id, deps))) : all;
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState<Shift | null>(null);
  const [defaults, setDefaults] = useState<{ employeeId?: string | undefined; day?: string | undefined }>({});
  return (
    <>
      <PlanView
        editable
        canClear={canClear}
        allowed={allowed}
        lockDept={lockDept}
        onAdd={(employeeId, day) => { setShift(null); setDefaults({ employeeId, day }); setOpen(true); }}
        onEdit={(s) => { setShift(s); setOpen(true); }}
      />
      <ShiftDialog open={open} onOpenChange={setOpen} shift={shift} defaults={defaults} employees={employees} absences={absences} custom={custom} />
    </>
  );
}
