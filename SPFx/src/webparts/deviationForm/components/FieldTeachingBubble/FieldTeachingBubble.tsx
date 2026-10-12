import React, { useEffect, useReducer } from 'react';
import { DirectionalHint, TeachingBubble } from '@fluentui/react';
import { IFieldTeachingBubble } from '../../types';

interface IFieldTeachingBubbleProps {
    target: string;
    bubble: IFieldTeachingBubble;
    onClose: () => void;
}

const FieldTeachingBubble: React.FC<IFieldTeachingBubbleProps> = ({ target, bubble, onClose }) => {
    // Callout only recalculates its position on render, so re-render on scroll/resize to keep the bubble attached to the field
    const [, forceRender] = useReducer((x: number) => x + 1, 0);
    useEffect(() => {
        window.addEventListener('scroll', forceRender, true);
        window.addEventListener('resize', forceRender);
        return () => {
            window.removeEventListener('scroll', forceRender, true);
            window.removeEventListener('resize', forceRender);
        };
    }, []);

    return (
        <TeachingBubble
            target={target}
            headline={bubble.headline}
            calloutProps={{ directionalHint: DirectionalHint.rightCenter, setInitialFocus: false }}
            focusTrapZoneProps={{ disabled: true }}
            primaryButtonProps={{ children: bubble.buttonText || 'Ok', onClick: onClose }}
        >
            {bubble.text}
        </TeachingBubble>
    );
};

export default FieldTeachingBubble;
