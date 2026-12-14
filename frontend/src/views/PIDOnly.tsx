import { Panel, useL } from '../components/ui';
import { PID } from './Overview';

export default function PIDOnly() {
  const L = useL();
  return <Panel title={L('استجابة التوأم الرقمي', 'Digital-twin response')}><PID /></Panel>;
}
