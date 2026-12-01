// A title block whose title is the aipolicy wordmark (design pass, part 4). For .astro pages: an element passed as a
// prop from an .astro file does not reach a Preact component as an element, so the wordmark is placed here.
//   <BrandBlock tag="Advisory" cells={[{ k: 'Offered', v: 'On request' }, …]} />
import { TitleBlock } from '../ds/TitleBlock.jsx';
import { Brand } from '../Brand.jsx';

export function BrandBlock(props) { return <TitleBlock title={<Brand />} {...props} />; }
export default BrandBlock;
