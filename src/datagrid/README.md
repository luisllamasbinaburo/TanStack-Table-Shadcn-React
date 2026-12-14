# DataGrid React

## Edición, actualización de datos y pegado

- En modo `buffered`, usa un `rowKey` único y estable. Al sustituir `data`, la tabla conserva los cambios pendientes por fila y columna. Si cambia el valor original en el servidor o desaparece una fila, el guardado se bloquea. Revisa y vuelve a editar la celda para aceptar la nueva base o descarta los cambios.
- Durante un guardado puedes seguir editando. Las modificaciones posteriores quedan pendientes para el siguiente guardado.
- Al vaciar un número o importe, el editor predeterminado devuelve `null`. Usa `validateEditValue` para rechazarlo en campos obligatorios o `parseEditValue` para personalizar la conversión.
- Con `selectionMode="cell"`, selecciona la celda inicial y pulsa Ctrl+V o Cmd+V para pegar texto tabulado desde Excel. El bloque sigue el orden visible y respeta las posiciones de las celdas no editables. Si no cabe en la página o falla una validación, se rechaza el bloque completo.
- Puedes traducir los errores mediante `i18n` con las claves `invalidOption`, `invalidNumber`, `invalidDate`, `missingRow`, `missingColumn`, `invalidValue`, `saveFailed`, `editConflict` e `invalidPaste`.
- Trata `change.key` como una clave opaca. Para identificar una celda usa `rowId` y `columnId`.

## Pruebas

Ejecuta `npm ci`, `npm test` y `npm run build` desde la raíz del proyecto.
