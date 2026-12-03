export const formatarReais = (centavos) => `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`;
