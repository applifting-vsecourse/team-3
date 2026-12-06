import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { mock } from 'jest-mock-extended';
import { PersonNameService } from './person-name.service';

const people = [
  { id: 'me', nickname: 'Já', name: 'Jana Malá' },
  { id: 'friend', nickname: 'Petra N.', name: 'Petra Nováková' },
  { id: 'stranger', nickname: 'Tom', name: 'Tomáš Dvořák' },
];

describe('PersonNameService (#346)', () => {
  const repository = mock<PersonRepository>();
  const service = new PersonNameService(repository);

  beforeEach(() => {
    jest.resetAllMocks();
    repository.closeAmong.mockResolvedValue(new Set(['friend']));
  });

  it('a visitor sees only nicknames, and nothing is looked up', async () => {
    await expect(service.namesFor(null, people)).resolves.toEqual([
      { nickname: 'Já', fullName: null },
      { nickname: 'Petra N.', fullName: null },
      { nickname: 'Tom', fullName: null },
    ]);
    expect(repository.closeAmong).not.toHaveBeenCalled();
  });

  it('I see my own full name and those of the people close to me, a stranger by the nickname', async () => {
    await expect(service.namesFor('me', people)).resolves.toEqual([
      { nickname: 'Já', fullName: 'Jana Malá' },
      { nickname: 'Petra N.', fullName: 'Petra Nováková' },
      { nickname: 'Tom', fullName: null },
    ]);
    // asked once, for the others, each once
    expect(repository.closeAmong).toHaveBeenCalledTimes(1);
    expect(repository.closeAmong).toHaveBeenCalledWith('me', [
      'friend',
      'stranger',
    ]);
  });

  it('asks nothing for a list of only me', async () => {
    await expect(service.closeTo('me', ['me', 'me'])).resolves.toEqual(
      new Set(['me']),
    );
    expect(repository.closeAmong).not.toHaveBeenCalled();
  });
});

describe('PersonNameService.viewersClose (#346, review #601)', () => {
  const repository = mock<PersonRepository>();
  const service = new PersonNameService(repository);

  it('asks once for all the viewers, the person counts as close to themselves', async () => {
    repository.closeViewers.mockResolvedValue(new Set(['admin-1']));

    await expect(
      service.viewersClose(['admin-1', 'admin-2', 'p', 'admin-1'], 'p'),
    ).resolves.toEqual(new Set(['admin-1', 'p']));
    expect(repository.closeViewers).toHaveBeenCalledTimes(1);
    expect(repository.closeViewers).toHaveBeenCalledWith('p', [
      'admin-1',
      'admin-2',
    ]);
  });
});
