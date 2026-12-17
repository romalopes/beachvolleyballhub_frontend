import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { CalendarCheck, MapPin, Users } from 'lucide-react';
import Tag from '../components/Tag';
import { isPrivateSession, statusLabel } from '../utils/training';
import MonthAgendaCalendar from '../components/calendar/MonthAgendaCalendar';
import { useCalendarEvents } from '../hooks/useTournaments';
import { addDays, monthGridDays, toISODate } from '../utils/calendar';
import LibraryHero from '../components/LibraryHero';
import EmptyState from '../components/EmptyState';
import type { TrainingSession } from '../api';

export default function Schedule() {
  const [mine, setMine] = useState(false);
  const [cursor, setCursor] = useState(() => new Date());
  const { user } = useAuth();
  const navigate = useNavigate();

  // Calendar range filters cover the full grid of the displayed month so
  // navigating months in the calendar refetches the events for that month.
  const rangeFilters = useMemo(() => {
    const days = monthGridDays(cursor);
    return {
      starts_at: toISODate(days[0]),
      ends_at: toISODate(addDays(days[days.length - 1], 1)),
    };
  }, [cursor]);

  // Use unified calendar events hook with personal filter
  const { calendarEvents: allCalendarEvents, loading } = useCalendarEvents(mine ? "my" : "all", rangeFilters);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      day: date.getDate(),
      month: date.toLocaleDateString('en-US', { month: 'short' }),
      weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
      time: date.toLocaleDateString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
  };

  if (loading) return <div className="loading">Loading...</div>;

  // Filter to only training sessions for the list view
  const mySessions = (allCalendarEvents || []).filter(ev => ev.type === "training");

  return (
    <div className="page">
      <LibraryHero
        eyebrow="Your schedule"
        title="Schedule"
        description="Upcoming training sessions and practice calendar."
        highlights={[
          { icon: CalendarCheck, label: "Upcoming sessions" },
          { icon: Users, label: "My sessions only" },
          { icon: MapPin, label: "Venue details" },
        ]}
        highlightsLabel="Schedule features"
        theme="library-hero--schedule"
      />

      {user && (
        <div className="schedule-filter">
          <label className="schedule-mine">
            <input
              type="checkbox"
              checked={mine}
              onChange={(event) => setMine(event.target.checked)}
            />
            <CalendarCheck size={14} aria-hidden="true" />
            My schedule only
          </label>
        </div>
      )}

      <div className="schedule-unified-view">
        <MonthAgendaCalendar
          cursor={cursor}
          onCursorChange={setCursor}
          events={allCalendarEvents || []}
          onDaySelect={() => {}}
          onViewAll={() => {}}
          selectedDateKey={undefined}
          eventTypeFilter={undefined}
          showAllEvents={false}
        />
        
        {mySessions.length === 0 ? (
          <EmptyState
            title={mine ? 'No sessions for you yet' : 'No scheduled sessions'}
            description={
              mine
                ? 'Trainings you are added to will appear here.'
                : 'Training sessions will appear here when scheduled.'
            }
          />
        ) : (
          <div className="schedule-list">
            {mySessions.map((event) => {
              const session = event.source as TrainingSession;
              const date = formatDate(session.starts_at);
              return (
                <div
                  key={session.id}
                  className={`schedule-item${session.status === 'cancelled' ? ' training-cancelled' : ''}`}
                  onClick={() => navigate(`/training/${session.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="schedule-date">
                    <span className="schedule-day">{date.day}</span>
                    <span className="schedule-month">{date.month}</span>
                  </div>
                  <div className="schedule-info">
                    <h4>{session.title}</h4>
                    <p>
                      <MapPin size={14} style={{ marginRight: '0.375rem', verticalAlign: 'middle' }} />
                      {session.location || 'No location'} &middot; {date.weekday} at {date.time}
                    </p>
                    <Tag>{statusLabel(session.status)}</Tag>
                    {isPrivateSession(session) && <Tag>Private</Tag>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
