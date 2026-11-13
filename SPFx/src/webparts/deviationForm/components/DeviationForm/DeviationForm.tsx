import React, { useState, useEffect, useRef, useContext } from 'react';
import strings from 'DeviationFormWebPartStrings';
import { flatten, range, padStart, clone } from 'lodash';
import {
    Checkbox,
    ChoiceGroup,
    ComboBox,
    DatePicker,
    DayOfWeek,
    DefaultButton,
    Dialog,
    DialogFooter,
    Dropdown,
    DropdownMenuItemType,
    IChoiceGroupOption,
    IconButton,
    IDropdownOption,
    MessageBar,
    MessageBarType,
    Spinner,
    SpinnerSize,
    TextField,
    TooltipHost,
    PrimaryButton
} from '@fluentui/react';
import ActionsHandler from '../../../../config/ActionsHandler';
import { DeviationFormContext } from '../../DeviationFormContext';
import {
    IDeviationForm,
    IDeviationFormAction,
    IDeviationFormField,
    IDeviationFieldMessage,
    DeviationFormPageType,
    DeviationActionType,
    DeviationActionIconPosition,
    IDeviationPageConfirmation,
    IDeviationFormMessage,
    IDeviationFormState,
    ISubmitResult,
    IBubbleState,
    Params,
    MessagePosition
} from '../../types';

import TimeSpanField from '../TimeSpanField/TimeSpanField';
import styles from './DeviationForm.module.scss';
import dayjs from 'dayjs';
import * as customParseFormat from 'dayjs/plugin/customParseFormat';
import useFunctionParams from './useFunctionParams';
import SearchableDropdown from '../SearchableDropdown/SearchableDropdown';
import ValidationPage from '../ValidationPage/ValidationPage';
import FieldTeachingBubble from '../FieldTeachingBubble/FieldTeachingBubble';
import { getMessageType } from '../../shared';

dayjs.extend(customParseFormat.default);

export interface IDeviationFormProps {
    form: IDeviationForm;
    setSelectedForm: (form: IDeviationForm) => void;
    toFormSelection: () => void;
    breadcrumbState: { breadcrumbs: string[], setBreadcrumbs: (breadcrumbs: string[]) => void };
    setBubbleState: React.Dispatch<React.SetStateAction<IBubbleState>>;
}

const DeviationForm: React.FC<IDeviationFormProps> = ({ form, setSelectedForm, breadcrumbState, toFormSelection, setBubbleState }: IDeviationFormProps) => {
    const context = useContext(DeviationFormContext);
    const [state, setState] = useState<IDeviationFormState>({
        currentPageNumber: 0,
        values: {
            stateOrMunicipalitySector: context.organization,
            reporterEmail: context.reporterEmail,
            reporterNAVIdentId: context.reporterNAVIdentId,
            form: form.title,
            selectedMunicipality: context.municipalityOrgNumber,
        },
        filteredOptions: {},
        valid: false,
        summaryConfirmed: false,
        submitting: false,
        submitResult: null,
        agreement: null,
        otherUnitNumber: null
    });
    const [activeTeachingBubble, setActiveTeachingBubble] = useState<string>(null);
    const [dismissedTeachingBubbles, setDismissedTeachingBubbles] = useState<string[]>([]);
    const getFunctionParams = useFunctionParams(state, context, form, setBubbleState);
    const [fieldTypes, setFieldTypes] = useState<Map<string, string>>(new Map<string, string>());
    const prevPageRef = useRef(state.currentPageNumber);
    const actionsHandler = new ActionsHandler(setState, setSelectedForm, context.config.forms, context);

    const hours = range(0, 24).map(key => ({ key, text: `${padStart(key.toString(), 2, '0')}` }));
    const minutes = range(0, 60).map(key => ({ key, text: `${padStart(key.toString(), 2, '0')}` }));

    const isFirstRender = useRef(true);

    useEffect(() => {
        const types = fieldTypes;
        setState(prevState => {
            let stateValues = clone(prevState.values);
            form.pages.forEach(page => {
                if (page.type === DeviationFormPageType.Input) {
                    page.fields.forEach(field => {
                        const values = new Map<string, string>();
                        if (field.additionalData) {
                            field.additionalData.forEach(d => {
                                values.set(d.key, eval(d.value) || d.fallback);
                            });
                        }
                        if (!types.has(field.key)) {
                            types.set(field.key, field.type);
                        }
                        if (field.defaultValue) {
                            stateValues = {
                                ...stateValues,
                                [field.key]:
                                    field.additionalData && values.has(field.defaultValue)
                                        ? values.get(field.defaultValue)
                                        : eval(field.defaultValue),
                            };
                        }
                    });
                }
            });
            return { ...prevState, values: stateValues };
        });
        setFieldTypes(types);
    }, []);

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return; // Skip the second useEffect on the first render
        }
        const [page] = form.pages.filter(p => p.key === state.currentPageNumber);
        if (page.disabled && eval(page.disabled)) {
            // Skip a disabled page in the direction of travel, so "Tilbake" doesn't bounce forward again
            const nextPageNumber = prevPageRef.current > state.currentPageNumber ? state.currentPageNumber - 1 : state.currentPageNumber + 1;
            prevPageRef.current = state.currentPageNumber;
            setState({ ...state, currentPageNumber: nextPageNumber });
            return;
        }
        if (page.type === DeviationFormPageType.Input) {
            const valid = page.fields.every(f => {
                const isRequiredValid = eval(f.required) ? !!state.values[f.key] : true;
                const isValueValid = state.values[f.key] !== undefined ? (f.valid !== undefined ? eval(f.valid) : true) : true;
                return isRequiredValid && isValueValid;
            });

            let updatedState = { ...state, valid };

            if (page.fields.every(f => eval(f.hidden)) || state?.skipPage?.page === state.currentPageNumber) {
                const nextPageNumber = prevPageRef.current < state.currentPageNumber ? state.currentPageNumber + 1 : state.currentPageNumber - 1;
                updatedState = { ...updatedState, currentPageNumber: nextPageNumber, skipPage: null };
                if (state?.skipPage?.addtobreadcrumbs) breadcrumbState.setBreadcrumbs([...breadcrumbState.breadcrumbs, eval(state.skipPage.addtobreadcrumbs)])
            }

            setState(updatedState);
        }

        prevPageRef.current = state.currentPageNumber;
    }, [state.values, state.currentPageNumber]);

    const onParseDateFromString = (value: string): Date => {
        const formats = ['DD/MM/YYYY', 'DD.MM.YYYY', 'DD-MM-YYYY', 'DD.MM.YY', 'DD-MM-YY', 'DD/MM/YY', 'D/M/YYYY', 'D/M/YY', 'D.M.YY', 'D.M.YYYY', 'D-M-YY', 'D-M-YYYY'];
        let date: dayjs.Dayjs = null;
        let valid = false;

        formats.forEach(format => {
            if (!valid) {
                date = dayjs(value, format, 'no', true);
                valid = date.isValid();
            } else return;
        });

        if (valid) return date.toDate();
        else return null;
    };

    const onDropDownSearch = (
        searchValue: string,
        initialValues: IDropdownOption[],
    ): IDropdownOption[] => {
        if (!searchValue || searchValue === '') {
            return [...initialValues];
        }

        const filteredOptions = [...initialValues].filter(
            (i) =>
                i.text.toLowerCase().includes(searchValue.toLowerCase()) &&
                (!i.itemType || i.itemType !== DropdownMenuItemType.Header),
        );

        return filteredOptions;
    }

    const renderFieldMessages = (messages: IDeviationFieldMessage[]): JSX.Element[] => {
        if (messages) return messages.map(m => (eval(m.display) && <MessageBar className={styles.fieldMessage} messageBarType={getMessageType(m.type)}><div className={styles.messageContent}>{m.content}</div></MessageBar>));
    };

    const renderField = (field: IDeviationFormField): JSX.Element => {
        let options: any[];
        if (!eval(field.hidden)) {
            switch (field.type) {
                case 'Choice':
                    {
                        if (typeof field.options === 'string') {
                            if (field.optionType?.type === 'object') {
                                const objects = eval(field.options);
                                options = objects.map((o: any) => ({
                                    key: o[field.optionType.key],
                                    text: (strings as any)[o[field.optionType.text]] || o[field.optionType.text],
                                    data: o.agreement || o.unit ? { agreement: o.agreement, unit: o.unit } : null
                                }));
                            } else if (field.optionType?.type === 'string') {
                                options = eval(field.options).map((o: any) => ({ key: o, text: (strings as any)[o] || o }));
                            }
                        } else options = field.options.map((o: string) => ({ key: o, text: (strings as any)[o] || o }));
                        const multiSelect = field.multiselect || false;
                        if (field.searchable) {
                            return (
                                <SearchableDropdown
                                    label={field.label}
                                    required={eval(field.required)}
                                    disabled={eval(field.disabled)}
                                    defaultSelectedKey={state.values[field.key]}
                                    options={state.filteredOptions[field.key] || options}
                                    onDismiss={() => setState({ ...state, filteredOptions: { ...state.filteredOptions, [field.key]: null } })}
                                    onChange={(_, option) => {
                                        let selectedValues = [] as any[];
                                        const newValues: any = { ...state.values };
                                        if (multiSelect) {
                                            const vals = state.values[field.key] || [];
                                            if (option.selected) {
                                                selectedValues = [...vals, option.key];
                                            } else selectedValues = vals.filter((v: any) => v !== option.key);
                                            newValues[field.key] = selectedValues;
                                        } else {
                                            newValues[field.key] = option.key;
                                            if ((field as any).optionOverrides) {
                                                const overrides = (field as any).optionOverrides.filter((o: any) => o.option === option.key || o.option === '*');
                                                overrides.forEach((ovr: any) => {
                                                    let overrideValue = ovr.value;
                                                    if (typeof overrideValue === 'string' && (overrideValue.startsWith('context.') || overrideValue.startsWith('state.') || overrideValue.startsWith('option.'))) {
                                                        try {
                                                            overrideValue = eval(overrideValue);
                                                        } catch {
                                                            console.error('Error evaluating override value:', overrideValue);
                                                        }
                                                        newValues[ovr.stateVariable] = overrideValue;
                                                    }
                                                });
                                            }
                                        }
                                        setState({
                                            ...state,
                                            values: newValues,
                                            filteredOptions: { ...state.filteredOptions, [field.key]: null },
                                            agreement: option?.data?.agreement,
                                            otherUnitNumber: option?.data?.unit || null
                                        });
                                    }}
                                    onSearchValueChanged={(searchValue) => {
                                        const newOptions = onDropDownSearch(searchValue, options);
                                        setState({ ...state, filteredOptions: { ...state.filteredOptions, [field.key]: newOptions } });
                                    }}
                                />
                            );
                        }
                        
                        return (
                            <div className={styles.field}>
                                <Dropdown
                                    placeholder={multiSelect && 'Velg en eller flere av de verdiene som stemmer'}
                                    dropdownWidth={500}
                                    styles={{ root: { width: '500px' } }}
                                    label={field.label}
                                    selectedKeys={state.values[field.key]}
                                    selectedKey={state.values[field.key]}
                                    required={eval(field.required)}
                                    disabled={eval(field.disabled)}
                                    options={options}
                                    multiSelect={multiSelect}
                                    onChange={(_, option) => {
                                        let selectedValues = [] as any[];
                                        const newValues: any = { ...state.values };
                                        if (multiSelect) {
                                            const vals = state.values[field.key] || [];
                                            if (option.selected) {
                                                selectedValues = [...vals, option.key];
                                            } else selectedValues = vals.filter((v: any) => v !== option.key);
                                            newValues[field.key] = selectedValues;
                                        } else {
                                            newValues[field.key] = option.key;
                                            // Declarative per-option overrides (update dependent fields)
                                            if ((field as any).optionOverrides) {
                                                const overrides = (field as any).optionOverrides.filter((o: any) => o.option === option.key || o.option === '*');
                                                overrides.forEach((ovr: any) => {
                                                    let overrideValue = ovr.value;
                                                    if (typeof overrideValue === 'string' && (overrideValue.startsWith('context.') || overrideValue.startsWith('state.') || overrideValue.startsWith('option.'))) {
                                                        try {
                                                            overrideValue = eval(overrideValue);
                                                        } catch {
                                                            console.error('Error evaluating override value:', overrideValue);
                                                        }
                                                    }
                                                    newValues[ovr.stateVariable] = overrideValue;
                                                });
                                            }
                                        }
                                        setState({ ...state, values: newValues });
                                    }}
                                />
                            </div>
                        );
                    }
                case 'ChoiceGroup':
                    {
                        const values = new Map<string, string>();
                        if (field.additionalData) {
                            field.additionalData.forEach(d => {
                                values.set(d.key, eval(d.value) || d.key);
                            });
                        }
                        if (typeof field.options === 'string') {
                            options = eval(field.options).map((o: any) => ({ key: values.has(o) ? values.get(o) : o, text: (strings as any)[o] || o }));
                        } else options = field.options.map((o: string) => ({ key: values.has(o) ? values.get(o) : o, text: (strings as any)[o] || o, disabled: field.disabledOptions?.length > 0 && field.disabledOptions.indexOf(o) > -1 }));
                        if (field.choiceInfoTexts) {
                            field.choiceInfoTexts.forEach((choiceText, i) => {
                                const choiceKey = choiceText.dynamicKey ? eval(choiceText.dynamicKey) || choiceText.key : choiceText.key;
                                const [replaceOption] = options.filter(o => o.key === choiceKey);
                                const screenReaderTextId = `screenReaderText-${field.key}-choice-tooltip-${i}`;
                                let key = choiceText.key;
                                if (field.additionalData) {
                                    const [match] = field.additionalData.filter(d => d.key === choiceText.key);
                                    key = match?.key ? eval(match.value) || choiceText.key : choiceText.key;
                                }

                                if (options.indexOf(replaceOption) !== -1) {
                                    const option: IChoiceGroupOption = {
                                        key: key,
                                    text: (strings as any)[choiceText.key] || choiceText.key,
                                        onRenderField: (props, render) => {
                                            return (
                                                <div className={styles.flexRowCenter}>
                                                    {render && render(props)}
                                                    <span
                                                        className={styles.screenReaderOnly}
                                                        id={screenReaderTextId}
                                                        aria-hidden='true'
                                                    >
                                                        {choiceText.text}
                                                    </span>
                                                    <TooltipHost content={choiceText.text} id={`${field.key}-choice-tooltip-${i}`}>
                                                        <IconButton tabIndex={-1} aria-hidden='true' styles={{ rootHovered: { background: 'none' }, rootPressed: { background: 'none' } }} iconProps={{ iconName: 'Info' }} />
                                                    </TooltipHost>
                                                </div>
                                            );
                                        }
                                    };
                                    options.splice(options.indexOf(replaceOption), 1, option);
                                }
                            });
                        }

                        // Removed label displaying unit name. Commented out in case it needs to be reintroduced.
                        /*                     if (field.additionalData) {
                                                field.additionalData.forEach((additionalData, i) => {
                                                    const optionRootClass = mergeStyles({ display: 'flex', alignItems: 'center', gap: '20px' });
                                                    const [replaceOption] = options.filter(o => o.text === additionalData.key);
                                                    const value = eval(additionalData.value) || additionalData.key;
                                                    if (options.indexOf(replaceOption) !== -1) {
                                                        const option = {
                                                            key: value,
                                                            text: additionalData.key,
                        
                                                                                                onRenderField: (props, render) => {
                                                                                                    return (
                                                                                                        <div className={optionRootClass}>
                                                                                                            {render!(props)}
                                                                                                            {value ? <span className={styles.additionalDataValue}>{value}</span>
                                                                                                                : <MessageBar messageBarType={MessageBarType.error}>Klarte ikke hente nødvendig data.</MessageBar>
                                                                                                            }
                                                                                                        </div>
                                                                                                    );
                                                                                                } 
                                                        };
                                                        options.splice(options.indexOf(replaceOption), 1, option);
                                                    }
                                                });
                                            } */

                        if (field.dynamicValue) {
                            const { variable, value, condition } = field.dynamicValue;
                            if (eval(condition.replace('{variable}', variable))) {
                                const [option] = (options as IChoiceGroupOption[]).filter(o => o.text === value);
                                if (state.values[field.key] !== option.key) {
                                    setState({ ...state, values: { ...state.values, [field.key]: option.key } });
                                }
                            }
                        }

                        if (field.infoText) {
                            const screenReaderChoiceGroupTextId = `screenReaderText-${field.key}-choicegroup-tooltip`;
                            
                            return (
                                <div className={styles.field}>
                                    <div className={styles.flexColumnGap}>
                                        {field.label && (
                                            <div className={styles.flexRowCenter}>
                                                <span className={styles.labelText}>
                                                    {field.label}
                                                    {eval(field.required) && <span className={styles.requiredAsterisk}>*</span>}
                                                </span>
                                                <span
                                                    className={styles.screenReaderOnly}
                                                    id={screenReaderChoiceGroupTextId}
                                                    aria-hidden='true'
                                                >
                                                    {field.infoText}
                                                </span>
                                                <TooltipHost content={field.infoText} id={`${field.key}-choicegroup-tooltip`}>
                                                    <IconButton tabIndex={-1} aria-hidden='true' styles={{ rootHovered: { background: 'none' }, rootPressed: { background: 'none' } }} iconProps={{ iconName: 'Info' }} />
                                                </TooltipHost>
                                            </div>
                                        )}
                                        {!field.label && (
                                            <div className={styles.infoIconContainer}>
                                                <span
                                                    className={styles.screenReaderOnly}
                                                    id={screenReaderChoiceGroupTextId}
                                                    aria-hidden='true'
                                                >
                                                    {field.infoText}
                                                </span>
                                                <TooltipHost content={field.infoText} id={`${field.key}-choicegroup-tooltip`}>
                                                    <IconButton tabIndex={-1} aria-hidden='true' styles={{ rootHovered: { background: 'none' }, rootPressed: { background: 'none' } }} iconProps={{ iconName: 'Info' }} />
                                                </TooltipHost>
                                            </div>
                                        )}
                                        {field.description && 
                                            <div className={styles.fieldDescription}>
                                                {field.description}
                                            </div>
                                        }
                                        <ChoiceGroup
                                            id='choiceGroup'
                                            selectedKey={state.values[field.key]}
                                            required={eval(field.required)}
                                            disabled={eval(field.disabled)}
                                            options={options}
                                            onChange={(_, option) => {
                                                const newValues = { ...state.values, [field.key]: option.key } as any;
                                                if (field.optionOverrides) {
                                                    const overrides = field.optionOverrides.filter(o => o.option === option.key || o.option === '*');
                                                    overrides.forEach(ovr => {
                                                        let overrideValue: any = ovr.value as any;
                                                        if (typeof overrideValue === 'string' && (overrideValue.startsWith('context.') || overrideValue.startsWith('state.') || overrideValue.startsWith('option.'))) {
                                                            overrideValue = eval(overrideValue);
                                                        }
                                                        (newValues as any)[ovr.stateVariable] = overrideValue;
                                                    });
                                                }
                                                setState({ ...state, values: newValues });
                                            }}
                                        />
                                    </div>
                                </div>
                            );
                        } else {
                            return (
                                <div className={styles.field}>
                                    {field.description && 
                                        <div className={styles.fieldDescription}>
                                            {field.description}
                                        </div>
                                    }
                                    <ChoiceGroup
                                        id='choiceGroup'
                                        label={field.label}
                                        selectedKey={state.values[field.key]}
                                        required={eval(field.required)}
                                        disabled={eval(field.disabled)}
                                        options={options}
                                        onChange={(_, option) => {
                                            const newValues = { ...state.values, [field.key]: option.key } as any;
                                            if (field.optionOverrides) {
                                                const overrides = field.optionOverrides.filter(o => o.option === option.key || o.option === '*');
                                                overrides.forEach(ovr => {
                                                    let overrideValue: any = ovr.value as any;
                                                    if (typeof overrideValue === 'string' && (overrideValue.startsWith('context.') || overrideValue.startsWith('state.') || overrideValue.startsWith('option.'))) {
                                                        overrideValue = eval(overrideValue);
                                                    }
                                                    (newValues as any)[ovr.stateVariable] = overrideValue;
                                                });
                                            }
                                            setState({ ...state, values: newValues });
                                        }}
                                    />
                                </div>
                            );
                        }
                    }
                case 'Text':
                    {
                        const textFieldId = `textField-${field.key}`;
                        const textField = (
                            <TextField
                                id={textFieldId}
                                label={field.label}
                                description={field.description}
                                disabled={eval(field.disabled)}
                                styles={{ description: { fontSize: '14px' } }}
                                placeholder={field.placeholder}
                                maxLength={field.maxLength}
                                value={state.values[field.key]}
                                required={eval(field.required)}
                                onChange={(_, value) => setState({ ...state, values: { ...state.values, [field.key]: value } })}
                                onFocus={() => {
                                    if (field.teachingBubble && dismissedTeachingBubbles.indexOf(field.key) === -1) setActiveTeachingBubble(field.key);
                                }}
                                multiline={field.multiline}
                            />
                        );
                        if (!field.teachingBubble) return textField;
                        return (
                            <>
                                {textField}
                                {activeTeachingBubble === field.key &&
                                    <FieldTeachingBubble
                                        target={`#${textFieldId}`}
                                        bubble={field.teachingBubble}
                                        onClose={() => {
                                            setActiveTeachingBubble(null);
                                            setDismissedTeachingBubbles([...dismissedTeachingBubbles, field.key]);
                                        }}
                                    />
                                }
                            </>
                        );
                    }
                case 'Date':
                    return (
                        <DatePicker
                            strings={context.config.datePickerStrings}
                            allowTextInput
                            parseDateFromString={onParseDateFromString}
                            firstDayOfWeek={DayOfWeek.Monday}
                            formatDate={date => !date ? '' : date.toLocaleDateString('nb-NO')}
                            maxDate={new Date()}
                            minDate={eval(field.minDate) || null}
                            disabled={eval(field.disabled)}
                            label={field.label}
                            value={state.values[field.key]}
                            onSelectDate={date => setState({ ...state, values: { ...state.values, [field.key]: date } })}
                            isRequired={eval(field.required)}
                        />
                    );
                case 'DateTime':
                    return (
                        <div className={styles.dateTimeWrapper}>
                            <div className={styles.dateTimeField}>
                                <DatePicker
                                    strings={context.config.datePickerStrings}
                                    allowTextInput
                                    parseDateFromString={onParseDateFromString}
                                    firstDayOfWeek={DayOfWeek.Monday}
                                    formatDate={date => !date ? '' : date.toLocaleDateString('nb-NO')}
                                    maxDate={new Date()}
                                    minDate={eval(field.minDate) || null}
                                    disabled={eval(field.disabled)}
                                    label={field.label}
                                    value={state.values[field.key]}
                                    onSelectDate={date => setState({ ...state, values: { ...state.values, [field.key]: date } })}
                                    isRequired={eval(field.required)}
                                />
                                <div className={eval(field.required) && !state.values[field.key] ? styles.timePickerCenter : styles.timePickerEnd}>
                                    <div className={styles.timeControls}>
                                        <span>Kl.</span>
                                        <ComboBox
                                            className={styles.input}
                                            options={hours}
                                            autoComplete="on"
                                            calloutProps={{ styles: { root: { maxHeight: '200px', overflow: 'auto', width: '80px' } } }}
                                            selectedKey={new Date(state.values[field.key]).getHours()}
                                            disabled={!state.values[field.key]}
                                            onChange={(_, o) => {
                                                const date: Date = state.values[field.key];
                                                date.setHours(o.key as number);
                                                setState({ ...state, values: { ...state.values, [field.key]: date } });
                                            }}
                                        />
                                        <span className={styles.dateTimeColon}> : </span>
                                        <ComboBox
                                            className={styles.input}
                                            options={minutes}
                                            autoComplete="on"
                                            calloutProps={{ styles: { root: { maxHeight: '200px', overflow: 'auto', width: '80px' } } }}
                                            selectedKey={new Date(state.values[field.key]).getMinutes()}
                                            disabled={!state.values[field.key]}
                                            onChange={(_, o) => {
                                                const date: Date = state.values[field.key];
                                                date.setMinutes(o.key as number);
                                                setState({ ...state, values: { ...state.values, [field.key]: date } });
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                            {field.valid !== undefined && state.values[field.key] !== undefined &&
                                !eval(field.valid) && <MessageBar styles={{ root: { marginTop: '5px' } }} messageBarType={MessageBarType.error}>{field.errorMessage}</MessageBar>}
                        </div>
                    );
                case 'TimeSpan':
                    return <TimeSpanField label={field.label} onChange={(value) => setState({ ...state, values: { ...state.values, [field.key]: value } })} />;
                case 'Number':
                    {
                        const valid = state.values[field.key] && field.valid !== undefined ? eval(field.valid) : true;
                        return (
                            <TextField
                                type='number'
                                errorMessage={valid ? '' : field.errorMessage}
                                label={field.label}
                                value={state.values[field.key]}
                                required={eval(field.required)}
                                onChange={(_, value) => setState({ ...state, values: { ...state.values, [field.key]: value } })}
                            />
                        );
                    }
                case 'Checkbox':
                    {
                        const screenReaderCheckboxTextId = `screenReaderText-${field.key}-tooltip`;
                        if (field.infoText) {
                            return (
                                <div className={styles.checkboxContainer}>
                                    <div className={styles.flexRowCenter}>
                                        <Checkbox
                                            label={field.label}
                                            checked={state.values[field.key]}
                                            onChange={(_, checked) => setState({ ...state, values: { ...state.values, [field.key]: checked } })}
                                        />
                                        <span
                                            className={styles.screenReaderOnly}
                                            id={screenReaderCheckboxTextId}
                                            aria-hidden='true'
                                        >
                                            {field.infoText}
                                        </span>
                                        <TooltipHost content={field.infoText} id={`${field.key}-choice-tooltip`}>
                                            <IconButton tabIndex={-1} aria-hidden='true' styles={{ rootHovered: { background: 'none' }, rootPressed: { background: 'none' } }} iconProps={{ iconName: 'Info' }} />
                                        </TooltipHost>
                                    </div>
                                    {field.description &&
                                        <span className={styles.checkBoxDescription}>{field.description}</span>
                                    }
                                    {renderFieldMessages(field.messages)}
                                </div>
                            );
                        } else return (
                            <div className={styles.checkboxContainer}>
                                <Checkbox
                                    label={field.label}
                                    checked={state.values[field.key]}
                                    onChange={(_, checked) => setState({ ...state, values: { ...state.values, [field.key]: checked } })}
                                />
                                {renderFieldMessages(field.messages)}
                            </div>
                        );
                    }
                default:
                    break;
            }
        }
    };

    const renderSummary = (values: any): JSX.Element => {
        const fields = flatten(form.pages.filter(p => p.type === DeviationFormPageType.Input).map(p => p.fields.filter(f => !eval(f.hidden) && eval(f.showInSummary) !== false).map(f => ({ fieldName: f.key, field: f.label || p.title, value: values[f.key], options: f.options, optionType: f.optionType }))));
        const getValue = (field: any): any => {
            if (field.value instanceof Date) {
                if (fieldTypes.get(field.fieldName) === 'DateTime') {
                    return `${field.value.toLocaleDateString('no')} Kl. ${field.value.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}`;
                } else return field.value.toLocaleDateString('no');
            } else if (field.optionType?.type === 'object') {
                if (typeof field.options === 'string') field.options = eval(field.options);
                const [option] = field.options.filter((o: any) => o[field.optionType.key] === field.value);
                return (strings as any)[option[field.optionType.text]] || option[field.optionType.text];
            } else if (field.value instanceof Array) {
                return field.value.map((v: any) => (strings as any)[v]).join(', ');
            }
            else if (typeof field.value === 'boolean') {
                return field.value ? strings.Yes : strings.No;
            }
            return (strings as any)[field.value] || field.value;
        };

        return (
            <div className={styles.summaryFields}>
                {fields.map(f => {
                    if (f.value !== undefined) {
                        return (
                            <div className={styles.summaryField}>
                                <div className={styles.summaryFieldLabel}>{f.field}</div>
                                <div className={styles.summaryFieldValue}>{getValue(f)}</div>
                            </div>
                        );
                    }
                })}
                <Checkbox
                    className={styles.checkbox}
                    checked={state.summaryConfirmed}
                    label={state.values.category === 'Violation of personal data security' ? strings.SummaryConfirmationPersonaldata : strings.SummaryConfirmation}
                    onChange={(_, checked) => setState({ ...state, summaryConfirmed: checked })}
                />
            </div>
        );
    };
    const renderAction = (action: IDeviationFormAction): JSX.Element => {
        const invoke = action.invoke.conditionalInvoke && eval(action.invoke.conditionalInvoke.condition)
            ? action.invoke.conditionalInvoke
            : action.invoke;

        const functionName = invoke.functionName;
        const invokeParams = invoke.params;

        const params: Params = getFunctionParams(invokeParams, action.key, functionName);
        const iconRightStyles = { flexContainer: { flexDirection: 'row-reverse' } };
        if (action.type === DeviationActionType.Default)
            return <DefaultButton
                styles={action.iconPosition === DeviationActionIconPosition.Right ? iconRightStyles : {}}
                iconProps={action.iconProps}
                text={action.label}
                disabled={eval(action.disabled)}
                onClick={() => {
                    if (action.addtobreadcrumbs) breadcrumbState.setBreadcrumbs([...breadcrumbState.breadcrumbs, eval(action.addtobreadcrumbs)]);
                    if (eval(action.removefrombreadcrumbs)) {
                        const crumbs = breadcrumbState.breadcrumbs.slice();
                        crumbs.splice(crumbs.length - 1, 1);
                        breadcrumbState.setBreadcrumbs(crumbs);
                    }
                    actionsHandler.invoke(functionName, params);
                }}
            />;
        if (action.type === DeviationActionType.Primary)
            return <PrimaryButton
                iconProps={action.iconProps}
                text={action.label}
                disabled={eval(action.disabled)}
                onClick={() => {
                    if (action.addtobreadcrumbs) breadcrumbState.setBreadcrumbs([...breadcrumbState.breadcrumbs, eval(action.addtobreadcrumbs)]);
                    if (eval(action.removefrombreadcrumbs)) {
                        const crumbs = breadcrumbState.breadcrumbs.slice();
                        crumbs.splice(crumbs.length - 1, 1);
                        breadcrumbState.setBreadcrumbs(crumbs);
                    }
                    actionsHandler.invoke(functionName, params);
                }}
            />;
    };

    const renderMessages = (messages: IDeviationFormMessage[]): JSX.Element[] => {
        if (messages) return messages.map(m => (eval(m.display) && <MessageBar className={styles.message} messageBarType={getMessageType(m.type)}><div className={styles.messageContent}>{m.content}</div></MessageBar>));
    };

    const renderContent = (content: string, format: string[], confirmation: IDeviationPageConfirmation, messages: IDeviationFormMessage[]): JSX.Element => {
        const formatString = (string: string, ...args: string[]): string => {
            return string.replace(/{(\d+)}/g, (match, number) => {
                return typeof args[number] !== 'undefined'
                    ? (strings as any)[args[number]]?.toLowerCase() || args[number]?.toLowerCase()
                    : (strings as any)[match].toLocaleLowerCase() || match.toLocaleLowerCase();
            });
        };
        // The confirmation is UI-only: it lives in the form state, not in state.values, so it is never submitted
        const renderConfirmation = (): JSX.Element => confirmation?.field &&
            <Checkbox
                className={styles.checkbox}
                label={confirmation.field.label}
                required={eval(String(confirmation.required))}
                checked={!!state[confirmation.field.key]}
                onChange={(_, checked) => setState({ ...state, [confirmation.field.key]: checked })}
            />;
        if (!format || format.length === 0) return (
            <div className={styles.infoContent}>
                <div role='banner' aria-label={content} dangerouslySetInnerHTML={{ __html: content }} />
                {renderConfirmation()}
            </div>
        );
        try {
            const resolvedVariables = format.map(f => f.indexOf('state.') !== -1 || f.indexOf('context.') !== -1 ? (eval(f) as string) : f);
            if (resolvedVariables.indexOf(undefined) !== -1) throw new Error('Klarte ikke hente nødvendig data.');
            const formattedContent = formatString(content, ...resolvedVariables);
            return (
                <div className={styles.infoContent}>
                    <div role='banner' aria-label={formattedContent} dangerouslySetInnerHTML={{ __html: formattedContent }} />
                    {renderConfirmation()}
                </div>
            );
        } catch (error: any) {
            return <MessageBar messageBarType={MessageBarType.error}>{error.message}</MessageBar>;
        }
    };

    const getSubmitResultSubtext = (result: ISubmitResult): string => {
        if (!result) return;
        const { status, text } = result;
        if (range(200, 299).indexOf(status) === -1) return `Innsending feilet. Prøv igjen senere eller meld feil i Porten. Feilmelding: ${text}`;
        return text;
    };

    return (
        <div className={state.submitting && styles.spinner}>
            {form.pages.filter(page => page.key === state.currentPageNumber)
                .map(page => {
                    // A disabled page is skipped in the useEffect above (in the direction of travel)
                    if (eval(page.disabled)) return null;
                    else return (
                        <div className={styles.page}>
                            <Dialog
                                dialogContentProps={{ title: 'Registrer avvik', subText: getSubmitResultSubtext(state.submitResult), showCloseButton: true }}
                                hidden={!state.submitResult}
                                onDismiss={toFormSelection}>
                                <DialogFooter>
                                    <DefaultButton text='Lukk' onClick={state.submitResult?.status && range(200, 299).indexOf(state.submitResult.status) === -1 ?
                                        () => setState({ ...state, submitResult: null }) : toFormSelection} />
                                </DialogFooter>
                            </Dialog>
                            {state.submitting ?
                                <Spinner size={SpinnerSize.large} label='Sender inn...' />
                                :
                                <>
                                    {renderMessages(page.messages?.filter(m => m.position === MessagePosition.Top))}
                                    {page.title &&
                                        <header role='banner' aria-label={page.title}>
                                            <h2>{page.title}</h2>
                                        </header>
                                    }
                                    {page.type === DeviationFormPageType.Validation &&
                                        <ValidationPage
                                            currentPageNumber={state.currentPageNumber}
                                            previousPageNumber={prevPageRef.current}
                                            renderConditions={page.renderConditions}
                                            state={state}
                                            setPagenumber={(number) => setState({ ...state, currentPageNumber: number })}
                                            toFormSelection={toFormSelection}
                                        />
                                    }
                                    {page.type === DeviationFormPageType.Input &&
                                        page.fields?.map(field => renderField(field))
                                    }
                                    {page.type === DeviationFormPageType.Info &&
                                        renderContent(page.content, page.format, page.confirmation, page.messages)
                                    }
                                    {page.type === DeviationFormPageType.Summary &&
                                        renderSummary(state.values)
                                    }
                                    {renderMessages(page.messages?.filter(m => m.position === MessagePosition.Bottom))}
                                    <div className={styles.actions}>
                                        {page.actions?.filter(action => !action.hidden || !eval(action.hidden)).map(action => renderAction(action))}
                                    </div>
                                </>
                            }
                        </div>
                    )
                })}
        </div>
    );
};

export default DeviationForm;