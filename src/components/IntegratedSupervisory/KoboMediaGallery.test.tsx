import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('./koboMedia',()=>({buildGallery:()=>Array.from({length:100},(_,i)=>({submissionId:i,basename:'image-'+i,record:{}}))}));
vi.mock('./KoboMediaViewer',()=>({KoboThumb:({attachment,onOpen}:any)=><button onClick={onOpen}>{attachment.basename}</button>,KoboLightbox:({index}:any)=><p data-testid="index">{index}</p>}));
import KoboMediaGallery from './KoboMediaGallery';
afterEach(cleanup);
it('bounds thumbnails and opens the correct full-list lightbox item on later pages',()=>{
 render(<KoboMediaGallery cache={null} cfg={null}/>);
 expect(screen.getAllByRole('button',{name:/^image-/})).toHaveLength(48);
 fireEvent.click(screen.getByRole('button',{name:'Next table page'}));
 expect(screen.getAllByRole('button',{name:/^image-/})).toHaveLength(48);
 fireEvent.click(screen.getByRole('button',{name:'image-48'}));
 expect(screen.getByTestId('index')).toHaveTextContent('48');
 fireEvent.click(screen.getByRole('button',{name:'Next table page'}));
 expect(screen.getAllByRole('button',{name:/^image-/})).toHaveLength(4);
});
