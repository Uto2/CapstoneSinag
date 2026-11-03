import React from 'react';
import ScratchpadOverlay from './visual/ScratchpadOverlay';
export default function ScratchpadModal({visible,onClose,ownerId,attemptId,stepId,question}:{visible:boolean;onClose:()=>void;ownerId:string;attemptId:string;stepId:string;question?:string}){
 return visible&&ownerId&&attemptId&&stepId?<ScratchpadOverlay key={JSON.stringify([ownerId,attemptId,stepId])} ownerId={ownerId} attemptId={attemptId} stepId={stepId} onClose={onClose} question={question}/>:null;
}
