-- Etiqueta opcional que explica el origen de una versión (por ejemplo, «Variante relajada»).
ALTER TABLE itinerario
    ADD COLUMN etiqueta varchar(60);
