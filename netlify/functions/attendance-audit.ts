import { createClient } from '@supabase/supabase-js';

export default async function handler(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(
      JSON.stringify({ error: 'Missing client credentials or service role env variables.' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Admin client to query bypassing RLS
  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const today = new Date().toISOString().split('T')[0];

  try {
    // 1. Fetch active employees
    const { data: employees, error: empError } = await supabase
      .from('employees')
      .select('id, full_name')
      .eq('status', 'active');

    if (empError) throw empError;

    // 2. Fetch recorded attendance IDs for today
    const { data: attendance, error: attError } = await supabase
      .from('attendance')
      .select('employee_id')
      .eq('attendance_date', today);

    if (attError) throw attError;

    const loggedIds = new Set((attendance || []).map(a => a.employee_id));
    const missingEmployees = (employees || []).filter(e => !loggedIds.has(e.id));

    if (missingEmployees.length > 0) {
      console.warn(`[Audit Alert] Attendance logs missing for ${missingEmployees.length} employees on ${today}`);
      
      // Hook here to trigger SMS/Email alerts to supervisors
      // e.g. await sendSmsAlert(missingEmployees);

      return new Response(
        JSON.stringify({
          status: 'warning',
          message: `Attendance checks failed. Logs missing for ${missingEmployees.length} active employees.`,
          missing: missingEmployees.map(e => e.full_name)
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        status: 'success',
        message: 'All active employees have attendance registered for today.'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  } catch (err: any) {
    console.error('[Audit Error] Exception thrown in scheduled function:', err);
    return new Response(
      JSON.stringify({ error: err.message || 'Server error' }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// Netlify configuration schema for scheduled trigger
export const config = {
  path: "/.netlify/functions/attendance-audit",
  schedule: "30 23 * * *" // 11:30 PM daily cron
};
