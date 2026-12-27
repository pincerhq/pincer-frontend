/**
 * Company — the memento knowledge-brain console. An operating surface, not a
 * page: a section with a submenu, like Telephony.
 *
 *   Search     REAL   agent runs memento `search`, answers with sources
 *   Memory     REAL   store / inspect / forget keys via memento tools
 *                      (key inventory is local — memento has no list tool)
 *   Documents  REAL   Pincer's storage root via /api/storage — browse,
 *                      preview, edit text, upload, move, delete
 *   Sync       REAL-ish  health check runs memento `sync_status` via the agent
 *
 * Library and Photos used to sit between Memory and Sync. Both needed a REST
 * proxy for the MCP tools that nobody built, so both rendered demo documents
 * and demo image hits — they are gone rather than badged.
 */
import { useLocation } from 'react-router-dom';
import { SectionLayout } from '@/components/layout/SectionLayout';
import BrainSearchView from '@/pages/company/_components/BrainSearchView';
import BrainMemoryView from '@/pages/company/_components/BrainMemoryView';
import BrainDocumentsView from '@/pages/company/_components/BrainDocumentsView';
import BrainSyncView from '@/pages/company/_components/BrainSyncView';

const CompanyHome = () => {
  const { pathname } = useLocation();

  const renderView = () => {
    if (pathname === '/company-brain/memory') return <BrainMemoryView />;
    if (pathname === '/company-brain/documents') return <BrainDocumentsView />;
    if (pathname === '/company-brain/sync') return <BrainSyncView />;
    return <BrainSearchView />;
  };

  return <SectionLayout section="company">{renderView()}</SectionLayout>;
};

export default CompanyHome;
